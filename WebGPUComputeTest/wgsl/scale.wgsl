// Bindings and main are generated from the DSL; id identifies each sample.
kernelOutput[id.x] = kernelInput[id.x] * parameters.scale + parameters.offset.x;
