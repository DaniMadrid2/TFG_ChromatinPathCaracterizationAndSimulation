@fragment fn fragmentMain(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
    let count = arrayLength(&values);
    let column = min(u32(position.x / view.width * f32(count)), count - 1u);
    let height = clamp(values[column] / view.maximum, 0.0, 1.0);
    let uvY = 1.0 - position.y / 240.0;
    if (uvY > height) { return vec4<f32>(0.94, 0.96, 0.98, 1.0); }
    let colors = array<vec3<f32>, 3>(vec3<f32>(0.08, 0.55, 0.68), vec3<f32>(0.70, 0.25, 0.32), vec3<f32>(0.29, 0.58, 0.36));
    return vec4<f32>(colors[column % 3u], 1.0);
}
