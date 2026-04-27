#version 300 es

in vec3 aPosition;
in vec3 aNormal;

uniform mat4 uModel;
uniform mat4 uProjection;

uniform vec3 uLightPos;
uniform float uAmbientPower;
uniform vec3 uBaseColor;

uniform float uAttenuationConstant;
uniform float uAttenuationLinear;
uniform float uAttenuationQuadratic;

// 0 = Lambert
// 1 = Phong
// 2 = Blinn-Phong
// 3 = Toon
uniform int uLightingModel;

out vec3 vColor;

void main(){
    vec4 worldPos = uModel * vec4(aPosition,1.0);
    vec3 normal = normalize(mat3(uModel)*aNormal);

    vec3 lightDir = uLightPos - worldPos.xyz;
    float dist = length(lightDir);
    lightDir = normalize(lightDir);

    float att = 1.0 / (
        uAttenuationConstant +
        uAttenuationLinear * dist +
        uAttenuationQuadratic * dist * dist
    );

    float diff = max(dot(normal, lightDir), 0.0);
    vec3 viewDir = normalize(-worldPos.xyz);

    vec3 color = uAmbientPower * uBaseColor;

    // ===== 0: LAMBERT =====
    if(uLightingModel == 0){
        color += diff * uBaseColor * att;
    }

    // ===== 1: PHONG =====
    else if(uLightingModel == 1){
        vec3 reflectDir = reflect(-lightDir, normal);
        float spec = pow(max(dot(viewDir, reflectDir),0.0),32.0);

        color += diff * uBaseColor * att;
        color += spec * att;
    }

    // ===== 2: BLINN-PHONG =====
    else if(uLightingModel == 2){
        vec3 halfwayDir = normalize(lightDir + viewDir);
        float spec = pow(max(dot(normal, halfwayDir),0.0),32.0);

        color += diff * uBaseColor * att;
        color += spec * att;
    }

    // ===== 3: TOON =====
    else if(uLightingModel == 3){
        float levels = 4.0;
        float toonDiff = floor(diff * levels) / levels;

        color += toonDiff * uBaseColor;

        if(diff > 0.95){
            color += vec3(1.0);
        }
    }

    vColor = color;

    gl_Position = uProjection * worldPos;
}