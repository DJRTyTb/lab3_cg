#version 300 es

in vec3 aPosition;
in vec3 aNormal;

uniform mat4 uModel;
uniform mat4 uProjection;

out vec3 vPos;
out vec3 vNormal;

void main() {
    vec4 worldPos = uModel * vec4(aPosition, 1.0);

    vPos = worldPos.xyz;
    vNormal = normalize(mat3(uModel) * aNormal);

    gl_Position = uProjection * worldPos;
}