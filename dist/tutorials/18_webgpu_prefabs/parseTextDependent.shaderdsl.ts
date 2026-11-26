// Dos operaciones dependientes: selecciona ambas para transformarlas independientemente.
html "./dependent_selections/page.html"
<Pre/>
let samples=[-1,0,1]
let gain=0.5
let canvas=document.getElementById("gpu-output")

prefab scale(samples,gain) -> scaled {offset:0.5}


prefab render-bars(scaled,canvas) -> bars

<Pos>
