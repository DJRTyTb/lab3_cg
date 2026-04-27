const canvas = document.getElementById("glcanvas");
const gl = canvas.getContext("webgl2");

if (!gl) alert("WebGL2 not supported");

let progPhong, progGouraud;
let phongUniforms, gouraudUniforms;

// ================= SETTINGS =================

const SHADING = {
    GOURAUD: 0,   // per-vertex
    PHONG: 1      // per-fragment
};

const LIGHTING = {
    LAMBERT: 0,
    PHONG: 1,
    BLINN: 2,
    TOON: 3
};

let currentShading = SHADING.GOURAUD;
let currentLighting = LIGHTING.LAMBERT;

let anglex = 0;
let angley = 0;
let anglez = 0;

let lightPos = [-1.6, -1.0, -1.0];

let ambientPower = 0.2;
let baseColor = [0.2, 0.9, 0.3];

let attConstant = 1.0;
let attLinear = 0.0;
let attQuadratic = 0.0;

let isRotating = true;

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();

gl.enable(gl.DEPTH_TEST);

document.getElementById("rotateCheckbox").onchange = e => {
    isRotating = e.target.checked;
};

document.getElementById("toggleShading").onclick = () => {
    currentShading =
        (currentShading === SHADING.PHONG)
        ? SHADING.GOURAUD
        : SHADING.PHONG;
};

document.getElementById("toggleLighting").onclick = () => {
    currentLighting = (currentLighting + 1) % 4;
};

document.getElementById("ambientPlus").onclick = () => ambientPower = Math.min(1, ambientPower + 0.02);
document.getElementById("ambientMinus").onclick = () => ambientPower = Math.max(0, ambientPower - 0.02);

document.getElementById("linearPlus").onclick = () => attLinear = Math.min(1, attLinear + 0.01);
document.getElementById("linearMinus").onclick = () => attLinear = Math.max(0, attLinear - 0.01);

document.getElementById("quadPlus").onclick = () => attQuadratic = Math.min(1, attQuadratic + 0.01);
document.getElementById("quadMinus").onclick = () => attQuadratic = Math.max(0, attQuadratic - 0.01);

// ================= SHADERS =================

async function loadShader(url){
    const res = await fetch(url);
    return await res.text();
}

/**
 * Создаёт shader program
 */
function createProgram(vsSource, fsSource){
    function compile(type, src){
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);

        if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)){
            console.error(gl.getShaderInfoLog(s));
        }

        return s;
    }

    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vsSource));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fsSource));
    gl.linkProgram(program);

    return program;
}

function getUniforms(prog){
    return {
        model: gl.getUniformLocation(prog,"uModel"),
        projection: gl.getUniformLocation(prog,"uProjection"),
        lightPos: gl.getUniformLocation(prog,"uLightPos"),
        ambientPower: gl.getUniformLocation(prog,"uAmbientPower"),
        baseColor: gl.getUniformLocation(prog,"uBaseColor"),
        shadingModel: gl.getUniformLocation(prog,"uShadingModel"),
        lightingModel: gl.getUniformLocation(prog,"uLightingModel"),
        attConst: gl.getUniformLocation(prog,"uAttenuationConstant"),
        attLin: gl.getUniformLocation(prog,"uAttenuationLinear"),
        attQuad: gl.getUniformLocation(prog,"uAttenuationQuadratic")
    };
}

// ================= MATRICES =================

function createPerspectiveMatrix(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2);
    const nf = 1 / (near - far);

    return new Float32Array([
        f/aspect,0,0,0,
        0,f,0,0,
        0,0,(far+near)*nf,-1,
        0,0,(2*far*near)*nf,0
    ]);
}

function createTransformMatrix(ax, ay, az, sx, sy, sz, tx, ty, tz) {
    const cx = Math.cos(ax), sx_ = Math.sin(ax);
    const cy = Math.cos(ay), sy_ = Math.sin(ay);
    const cz = Math.cos(az), sz_ = Math.sin(az);

    const rx = [1,0,0,0, 0,cx,sx_,0, 0,-sx_,cx,0, 0,0,0,1];
    const ry = [cy,0,-sy_,0, 0,1,0,0, sy_,0,cy,0, 0,0,0,1];
    const rz = [cz,sz_,0,0, -sz_,cz,0,0, 0,0,1,0, 0,0,0,1];
    const s  = [sx,0,0,0, 0,sy,0,0, 0,0,sz,0, 0,0,0,1];

    function mul(a,b){
        const r=new Float32Array(16);
        for(let c=0;c<4;c++)
            for(let r0=0;r0<4;r0++)
                r[c*4+r0]=a[0*4+r0]*b[c*4+0]+a[1*4+r0]*b[c*4+1]+a[2*4+r0]*b[c*4+2]+a[3*4+r0]*b[c*4+3];
        return r;
    }

    let m = mul(rz, mul(ry, rx));
    m = mul(m, s);

    m[12]=tx; m[13]=ty; m[14]=tz; m[15]=1;
    return m;
}

// ================= OBJ =================

async function loadOBJ(url){
    const res=await fetch(url);
    const text=await res.text();
    const lines=text.split("\n");

    const pos=[], nor=[], vertices=[], indices=[];
    const map=new Map();

    function getIndex(v,vn){
        const key=v+"/"+vn;
        if(map.has(key)) return map.get(key);

        const px=pos[v*3], py=pos[v*3+1], pz=pos[v*3+2];
        const nx=vn>=0?nor[vn*3]:0;
        const ny=vn>=0?nor[vn*3+1]:0;
        const nz=vn>=0?nor[vn*3+2]:1;

        vertices.push(px,py,pz,nx,ny,nz);

        const id=vertices.length/6-1;
        map.set(key,id);
        return id;
    }

    for(let l of lines){
        l=l.trim();
        const p=l.split(/\s+/);

        if(p[0]=="v") pos.push(+p[1],+p[2],+p[3]);
        else if(p[0]=="vn") nor.push(+p[1],+p[2],+p[3]);
        else if(p[0]=="f"){
            const face=[];
            for(let i=1;i<p.length;i++){
                const t=p[i].split("/");
                face.push(getIndex(parseInt(t[0])-1, t[2]?parseInt(t[2])-1:-1));
            }
            for(let i=1;i<face.length-1;i++)
                indices.push(face[0],face[i],face[i+1]);
        }
    }

    return {
        vertices:new Float32Array(vertices),
        indices:new Uint32Array(indices)
    };
}

// ================= INIT =================

let program, uniforms;
let objects=[];

async function init(){
    const phongVS = await loadShader("./shaders/phong_vertex.glsl");
    const phongFS = await loadShader("./shaders/phong_fragment.glsl");

    const gouraudVS = await loadShader("./shaders/gouraud_vertex.glsl");
    const gouraudFS = await loadShader("./shaders/gouraud_fragment.glsl");

    progPhong = createProgram(phongVS, phongFS);
    progGouraud = createProgram(gouraudVS, gouraudFS);

    phongUniforms = getUniforms(progPhong);
    gouraudUniforms = getUniforms(progGouraud);

    const snowman = await loadOBJ("./models/Snowman.obj");
    const cube    = await loadOBJ("./models/cube.obj");
    const chess   = await loadOBJ("./models/Chess.obj");
    const house   = await loadOBJ("./models/House.obj");

    objects.push(
        { mesh: createMesh(snowman), tx: -3, ty: -1, tz: -6, scale: 0.5 },
        { mesh: createMesh(cube),    tx:  0, ty: -1, tz: -6, scale: 0.5 },
        { mesh: createMesh(chess),   tx:  3, ty: -1, tz: -6, scale: 0.2 },
        { mesh: createMesh(house),   tx:  0, ty:  1, tz: -10, scale: 0.5 }
    );

    requestAnimationFrame(render);
}

function createMesh(data){
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    gl.bufferData(gl.ARRAY_BUFFER,data.vertices,gl.STATIC_DRAW);

    const ebo=gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.indices,gl.STATIC_DRAW);

    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,6*4,0);

    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1,3,gl.FLOAT,false,6*4,3*4);

    return {vao,count:data.indices.length};
}

// ================= RENDER =================

function render(){
    if (!phongUniforms || !gouraudUniforms) {
        requestAnimationFrame(render);
        return;
    }

    gl.clearColor(0,0,0,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);

    const projection = createPerspectiveMatrix(
        Math.PI/4,
        canvas.width/canvas.height,
        0.1,
        100
    );

    let currentProgram = null;
    let currentUniforms = null;

    if(currentShading === SHADING.PHONG && progPhong){
        currentProgram = progPhong;
        currentUniforms = phongUniforms;
    }
    else if(currentShading === SHADING.GOURAUD && progGouraud){
        currentProgram = progGouraud;
        currentUniforms = gouraudUniforms;
    }

    if(!currentProgram || !currentUniforms){
        requestAnimationFrame(render);
        return;
    }

    gl.useProgram(currentProgram);

    gl.uniformMatrix4fv(currentUniforms.projection,false,projection);
    gl.uniform3fv(currentUniforms.lightPos, lightPos);
    gl.uniform1f(currentUniforms.ambientPower, ambientPower);
    gl.uniform3fv(currentUniforms.baseColor, baseColor);
    gl.uniform1i(currentUniforms.lightingModel, currentLighting);

    gl.uniform1f(currentUniforms.attConst, attConstant);
    gl.uniform1f(currentUniforms.attLin, attLinear);
    gl.uniform1f(currentUniforms.attQuad, attQuadratic);

    for(const obj of objects){
        const model = createTransformMatrix(
            anglex, angley, anglez,
            obj.scale, obj.scale, obj.scale,
            obj.tx, obj.ty, obj.tz
        );

        gl.uniformMatrix4fv(currentUniforms.model,false,model);
        gl.bindVertexArray(obj.mesh.vao);
        gl.drawElements(gl.TRIANGLES,obj.mesh.count,gl.UNSIGNED_INT,0);
    }

    if(isRotating){
        anglex+=0.005;
        angley+=0.005;
        anglez+=0.005;
    }

    updateUI();
    requestAnimationFrame(render);
}

function updateUI(){

    const shadingName =
        currentShading === SHADING.PHONG
        ? "Phong (fragment)"
        : "Gouraud (vertex)";

    const lightingName =
        currentLighting === LIGHTING.LAMBERT ? "Lambert" :
        currentLighting === LIGHTING.PHONG ? "Phong" :
        currentLighting === LIGHTING.BLINN ? "Blinn-Phong" :
        "Toon";

    document.getElementById("status").innerText =
        "Shading: " + shadingName + "\n" +
        "Lighting: " + lightingName + "\n" +
        "Ambient: " + ambientPower.toFixed(2) + "\n" +
        "Linear: " + attLinear.toFixed(2) + "\n" +
        "Quadratic: " + attQuadratic.toFixed(2);
}

init();