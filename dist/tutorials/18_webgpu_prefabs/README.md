# Prefabs WebGPU

Ejecuta `dnti_shaderdsl parse . --serve --no-backup-server` y abre `index.html`.

Las herramientas scale, map, combine y render-bars preceden a los usos normalize y signal-viewer. Cada una tiene niveles -1, 0, 1, 2 y 3. Normalizar usa límites conocidos, no una reducción para calcularlos.

En la extensión, coloca el cursor en una operación y usa Backprop/Postprop desde el menú contextual. Varias selecciones son independientes. `dependent_selections` conecta dos operaciones; `signal_viewer` las transforma como una unidad compuesta. El código exterior no cambia. El nivel -1 conserva TypeScript editable y metadatos plegables para volver al DSL.
