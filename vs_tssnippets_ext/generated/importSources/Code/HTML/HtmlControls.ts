/**
 * HTML controls for generated Shader DSL documents, independent of GPU backends.
 * Slider "slider1" 0:0.1:{limit} => factor binds before onInput executes.
 * htmlUI.control("Slider", "slider1", {min:0,max:10}).range(0,20,0.1).
 * Events are serialized across controls; step callbacks have their own queue.
 * dispose() removes listeners. Runtime code never reads template files itself.
 */
export type ControlKind = "Slider" | "NumberSelect" | "Select" | "Checkbox" | "Button" | "TextInput" | "Output";
export interface ControlOptions {
    min?: number; max?: number; step?: number; vertical?: boolean;
    value?: unknown; label?: string; choices?: readonly (string | number | { label: string; value: unknown })[];
    bind?: (value: any) => void;
}
/** Shared template descriptors; the Node HTML generator uses the same native elements as runtime. */
export const controlTemplates: Record<ControlKind, { tag: string; attributes: Record<string, string> }> = {
    Slider: { tag: "input", attributes: { type: "range", step: "0.001" } },
    NumberSelect: { tag: "input", attributes: { type: "number", step: "0.001" } },
    Select: { tag: "select", attributes: {} },
    Checkbox: { tag: "input", attributes: { type: "checkbox" } },
    Button: { tag: "button", attributes: { type: "button" } },
    TextInput: { tag: "input", attributes: { type: "text" } },
    Output: { tag: "output", attributes: {} },
};

/** One native control with typed values, live configuration and assignable event callbacks. */
export class HtmlControl {
    readonly element: HTMLElement;
    private committed: unknown;
    private optionValues: unknown[] = [];
    private readonly handlers = new Map<string, (event: Event) => unknown>();
    private readonly removers: Array<() => void> = [];
    private readonly listened = new Set<string>();
    private disposed = false;
    private binding?: (value: unknown) => void;

    /** Connect a generated native element and initialize it without emitting artificial user events. */
    constructor(readonly ui: HtmlUI, readonly kind: ControlKind, readonly id: string, options: ControlOptions = {}) {
        const element = document.getElementById(id);
        if (!element || element.tagName.toLowerCase() !== controlTemplates[kind].tag) throw new Error(`Missing or incompatible HTML ${kind}: ${id}`);
        this.element = element;
        if ((kind === "Slider" || kind === "NumberSelect") && !element.hasAttribute("value")) (element as HTMLInputElement).value = String(options.min ?? 0);
        if (kind === "Select") this.optionValues = Array.from((element as HTMLSelectElement).options).map(option => option.value);
        this.configure(options);
        this.committed = this.read();
        this.binding = options.bind;
        this.binding?.(this.committed);
        for (const name of ["input", "change", "click"]) this.listen(name);
    }
    /** Register native events once; additional DOM/custom events are connected on demand. */
    private listen(name: string): void {
        if (this.listened.has(name)) return;
        this.listened.add(name);
        const listener = (event: Event) => {
            try {
                const value = this.read();
                void this.ui.enqueue(async () => {
                    this.committed = value;
                    this.binding?.(value);
                    await this.handlers.get(name)?.(event);
                });
            } catch (error) { this.ui.report(error); }
        };
        this.element.addEventListener(name, listener);
        this.removers.push(() => this.element.removeEventListener(name, listener));
    }
    /** Last committed event value, rather than the value of a later queued DOM event. */
    get value(): any { return this.committed; }
    /** Assigning a value follows the same binding/event path as user input. */
    set value(value: unknown) { this.setValue(value); }
    /** Replace the callback associated with one native event without duplicating listeners. */
    on(name: string, handler: (event: Event) => unknown): this {
        if (this.disposed || !/^[A-Za-z][\w:-]*$/.test(name)) throw new Error(`Disposed control or invalid event: ${name}`);
        this.listen(name);
        this.handlers.set(name, handler); return this;
    }
    get onInput() { return this.handlers.get("input"); }
    set onInput(handler: ((event: Event) => unknown) | undefined) { if (handler) this.on("input", handler); else this.handlers.delete("input"); }
    get onChange() { return this.handlers.get("change"); }
    set onChange(handler: ((event: Event) => unknown) | undefined) { if (handler) this.on("change", handler); else this.handlers.delete("change"); }
    get onClick() { return this.handlers.get("click"); }
    set onClick(handler: ((event: Event) => unknown) | undefined) { if (handler) this.on("click", handler); else this.handlers.delete("click"); }

    /** Read the native representation, preserving the original value type of select options. */
    private read(): unknown {
        const input = this.element as HTMLInputElement;
        if (this.kind === "Slider" || this.kind === "NumberSelect") {
            if (!Number.isFinite(input.valueAsNumber) || !input.checkValidity()) throw new Error(`Invalid numeric value for ${this.id}`);
            return input.valueAsNumber;
        }
        if (this.kind === "Checkbox") return input.checked;
        if (this.kind === "Select") return this.optionValues[(this.element as HTMLSelectElement).selectedIndex];
        if (this.kind === "Output" || this.kind === "Button") return this.element.textContent;
        return input.value;
    }
    /** Change min/max/step and optionally vertical orientation; explicitly emit to update a linked variable. */
    range(min: number, max: number, step = 0.001, vertical = false): this {
        if (![min, max, step].every(Number.isFinite) || max < min || step <= 0) throw new Error(`Invalid range for ${this.id}`);
        const input = this.element as HTMLInputElement;
        input.min = String(min); input.max = String(max); input.step = String(step);
        const value = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : min;
        const steps = Math.min(Math.floor((max - min) / step + 1e-9), Math.max(0, Math.round((value - min) / step)));
        input.value = String(Number((min + steps * step).toPrecision(15)));
        if (vertical) { input.style.writingMode = "vertical-lr"; input.style.direction = "rtl"; }
        else { input.style.removeProperty("writing-mode"); input.style.removeProperty("direction"); }
        this.committed = this.read();
        this.binding?.(this.committed);
        return this;
    }
    /** Replace select entries while retaining values as strings, numbers or caller-defined objects. */
    choices(values: NonNullable<ControlOptions["choices"]>): this {
        if (this.kind !== "Select" || !values.length) throw new Error(`Select ${this.id} needs nonempty choices`);
        this.element.replaceChildren();
        this.optionValues = [];
        for (const value of values) {
            const entry = typeof value === "object" ? value : { label: String(value), value };
            const option = document.createElement("option");
            option.value = String(this.optionValues.length); option.textContent = entry.label;
            this.optionValues.push(entry.value); this.element.append(option);
        }
        this.committed = this.read(); return this;
    }
    /** Configure a control without dispatching events; event bindings update on the next emitted change. */
    configure(options: ControlOptions): this {
        if (this.kind === "Slider" || this.kind === "NumberSelect") {
            const input = this.element as HTMLInputElement;
            this.range(options.min ?? (input.min ? Number(input.min) : 0), options.max ?? (input.max ? Number(input.max) : 100), options.step ?? (input.step ? Number(input.step) : 0.001), options.vertical ?? false);
        }
        if (options.choices) this.choices(options.choices);
        if (options.label !== undefined) {
            if (this.kind === "Button" || this.kind === "Output") this.element.textContent = options.label;
            else this.element.setAttribute("aria-label", options.label);
        }
        if (options.bind) this.binding = options.bind;
        if (options.value !== undefined) this.setValue(options.value, false);
        return this;
    }
    /** Set a value, optionally notifying bindings and onInput listeners through the event queue. */
    setValue(value: unknown, emit = true): this {
        const input = this.element as HTMLInputElement;
        if (this.kind === "Checkbox") input.checked = Boolean(value);
        else if (this.kind === "Select") {
            const index = this.optionValues.findIndex(item => Object.is(item, value));
            if (index < 0) throw new Error(`Unknown option for ${this.id}`);
            (this.element as HTMLSelectElement).selectedIndex = index;
        } else if (this.kind === "Button" || this.kind === "Output") this.element.textContent = String(value);
        else input.value = String(value);
        this.committed = this.read();
        if (emit) this.element.dispatchEvent(new Event("input", { bubbles: true }));
        else this.binding?.(this.committed);
        return this;
    }
    /** Remove callbacks/listeners without removing the authored HTML element. */
    dispose(): void { this.disposed = true; this.removers.forEach(remove => remove()); this.removers.length = 0; this.handlers.clear(); this.listened.clear(); this.binding = undefined; }
}

/** Document-level control owner, event scheduler and reusable step factory. */
export class HtmlUI {
    private readonly controls = new Map<string, HtmlControl>();
    private tail: Promise<unknown> = Promise.resolve();
    private disposed = false;
    /** Register each ID once, matching the native tag generated from its template placeholder. */
    control(kind: ControlKind, id: string, options: ControlOptions = {}): HtmlControl {
        if (this.disposed || this.controls.has(id)) throw new Error(`Disposed UI or duplicate control: ${id}`);
        const control = new HtmlControl(this, kind, id, options); this.controls.set(id, control); return control;
    }
    /** Serialize native events across all controls and route asynchronous failures to the error outlet. */
    enqueue(callback: () => Promise<unknown>): Promise<void> {
        const operation = this.tail.catch(() => {}).then(async () => {
            if (!this.disposed) {
                await callback();
                const outlet = document.querySelector("[data-dnti-errors]");
                if (outlet) outlet.textContent = "";
            }
        });
        this.tail = operation.catch(error => this.report(error));
        return this.tail as Promise<void>;
    }
    /** Create a callable serialized step; its queue is independent so awaiting it inside an event cannot deadlock. */
    step(name: string, callback: (event?: Event) => Promise<unknown>): (event?: Event) => Promise<void> {
        let tail: Promise<unknown> = Promise.resolve();
        return event => {
            const operation = tail.catch(() => {}).then(async () => {
                if (this.disposed) throw new Error(`Disposed step: ${name}`);
                try { await callback(event); } catch (error) { throw new Error(`Step ${name}: ${String(error)}`); }
            });
            tail = operation; return operation;
        };
    }
    /** Fill arrays in place, preserving references held by calculations or snippets. */
    readInto(target: unknown, controls: HtmlControl[]): any {
        const values = controls.map(control => control.value);
        if (Array.isArray(target)) { target.splice(0, target.length, ...values); return target; }
        if (target instanceof Float32Array || target instanceof Int32Array || target instanceof Uint32Array) {
            if (target.length !== values.length || values.some(value => typeof value !== "number" || !Number.isFinite(value))) throw new Error("Control values must match the numeric typed array shape");
            if (target instanceof Float32Array && values.some(value => !Number.isFinite(Math.fround(value as number)))) throw new Error("Control value does not fit f32");
            if (!(target instanceof Float32Array) && values.some(value => !Number.isInteger(value) || (value as number) < (target instanceof Uint32Array ? 0 : -2147483648) || (value as number) > (target instanceof Uint32Array ? 4294967295 : 2147483647))) throw new Error("Control value does not fit the integer array");
            target.set(values as number[]); return target;
        }
        if (controls.length !== 1) throw new Error("Multiple controls require an array destination");
        return values[0];
    }
    /** Display errors in an authored outlet, falling back to the browser console. */
    report(error: unknown): void {
        const outlet = document.querySelector("[data-dnti-errors]");
        if (outlet) outlet.textContent = String(error); else console.error(error);
    }
    /** Await committed UI events, including any steps awaited by their callbacks. */
    async settled(): Promise<void> { await this.tail; }
    /** Remove listeners and ignore queued events; already submitted GPU work is not cancelled. */
    dispose(): void { this.disposed = true; this.controls.forEach(control => control.dispose()); this.controls.clear(); }
}

/** Parser setup is emitted only for HTML controls, events or step blocks. */
export const runtimeFeature: import("../WebGL/parser/runtimeFeature.js").RuntimeFeature = {
    imports: ['import { HtmlUI } from "/Code/HTML/HtmlControls.js";'],
    setup: () => ["const htmlUI = new HtmlUI();"],
};
/** Detection is kept with the implementation, as for the other runtime modules. */
export const detectUse = ({ source }: import("../WebGL/parser/runtimeFeature.js").RuntimeFeatureContext): boolean =>
    /^\s*(?:html\s+["']|(?:[A-Za-z_]\w*\s*=\s*)?(?:Slider|NumberSelect|Select|Checkbox|Button|TextInput|Output)\s+["']|step\s+[A-Za-z_]\w*\s*\{|(?:event|onInput|onChange|onClick)\s+)/m.test(source)
    || /\bhtmlUI\.(?:control|step|readInto)\s*\(/.test(source);
