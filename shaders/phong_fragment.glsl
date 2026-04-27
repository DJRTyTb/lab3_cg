#version 300 es
precision mediump float;

in vec3 vPos;
in vec3 vNormal;

out vec4 outColor;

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

void main() {

    vec3 ambient = uAmbientPower * uBaseColor;

    vec3 lightDir = uLightPos - vPos;
    float dist = length(lightDir);
    lightDir = normalize(lightDir);

    float att = 1.0 / (
        uAttenuationConstant +
        uAttenuationLinear * dist +
        uAttenuationQuadratic * dist * dist
    );

    float diff = max(dot(vNormal, lightDir), 0.0);
    vec3 viewDir = normalize(-vPos);

    vec3 color = ambient;

    // ===== 0: LAMBERT =====
    if(uLightingModel == 0){
        color += diff * uBaseColor * att;
    }

    // ===== 1: PHONG =====
    else if(uLightingModel == 1){
        vec3 reflectDir = reflect(-lightDir, vNormal);
        float spec = pow(max(dot(viewDir, reflectDir), 0.0), 32.0);

        color += diff * uBaseColor * att;
        color += spec * att;
    }

    // ===== 2: BLINN-PHONG =====
    else if(uLightingModel == 2){
        vec3 halfwayDir = normalize(lightDir + viewDir);
        float spec = pow(max(dot(vNormal, halfwayDir), 0.0), 32.0);

        color += diff * uBaseColor * att;
        color += spec * att;
    }

    // ===== 3: TOON =====
    else if(uLightingModel == 3){
        float levels = 4.0;
        float toonDiff = floor(diff * levels) / levels;

        color += toonDiff * uBaseColor;

        // "жёсткий" блик
        if(diff > 0.95){
            color += vec3(1.0);
        }
    }

    outColor = vec4(color, 1.0);
}