import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import fragmentShader from './shader/fragmentShader.glsl'
import simVertex from './shader/simVertex.glsl'
import simFragment from './shader/simFragment.glsl'
import vertexParticles from './shader/vertexParticles.glsl'

const scene = new THREE.Scene()
const width = window.innerWidth
const height = window.innerHeight
let time = 0

const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000)
camera.position.z = 4

const renderer = new THREE.WebGLRenderer()
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

renderer.setSize(width, height)
document.body.appendChild(renderer.domElement)

const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()

function onWindowResize() {
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setSize(width, height)
    render()
}

function setupEvents() {
    document.addEventListener('resize', onWindowResize, false)

    const dummy = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshBasicMaterial())

    document.addEventListener('pointermove', (e) => {
        pointer.x = (e.clientX / window.innerWidth) * 2 - 1
        pointer.y = -(e.clientY / window.innerHeight) * 2 + 1

        raycaster.setFromCamera(pointer, camera)
        const intersects = raycaster.intersectObject(dummy)
        if (intersects.length > 0) {
            const intersectPoints = intersects[0].point
            if (intersectPoints) {
                fboMaterial.uniforms.uMouse.value = new THREE.Vector2(
                    intersectPoints.x,
                    intersectPoints.y
                )
            }
        }
    })
}

function getRenderTarget() {
    const renderTarget = new THREE.WebGLRenderTarget(width, height, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
        type: THREE.FloatType,
    })

    return renderTarget
}

let size = 256
let fbo: THREE.WebGLRenderTarget<THREE.Texture>
let fbo1: THREE.WebGLRenderTarget<THREE.Texture>
let fboScene: THREE.Scene
let fboCamera: THREE.OrthographicCamera
let fboTexture: THREE.DataTexture
let fboMaterial: THREE.ShaderMaterial
let fboMesh

let info

function setupFbo() {
    fbo = getRenderTarget()
    fbo1 = getRenderTarget()
    fboScene = new THREE.Scene()
    fboCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)
    fboCamera.position.set(0, 0, 0.5)
    fboCamera.lookAt(0, 0, 0)

    let geometry = new THREE.PlaneGeometry(2, 2)

    const data = new Float32Array(size * size * 4)

    for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
            let index = (i + j * size) * 4
            let theta = Math.random() * Math.PI * 2
            let r = 0.5 + 0.5 * Math.random()
            data[index + 0] = r * Math.cos(theta)
            data[index + 1] = r * Math.sin(theta)
            data[index + 2] = 1
            data[index + 3] = 1
        }
    }

    fboTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType)
    fboTexture.magFilter = THREE.NearestFilter
    fboTexture.minFilter = THREE.NearestFilter

    fboTexture.needsUpdate = true

    fboMaterial = new THREE.ShaderMaterial({
        uniforms: {
            uPositions: { value: fboTexture },
            uInfo: { value: null },
            time: { value: null },
            uMouse: { value: new THREE.Vector2(0, 0) },
        },
        vertexShader: simVertex,
        fragmentShader: simFragment,
    })

    const infoArray = new Float32Array(size * size * 4)

    for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
            let index = (i + j * size) * 4
            infoArray[index + 0] = 0.5 * Math.random()
            infoArray[index + 1] = 0.5 * Math.random()
            infoArray[index + 2] = 1
            infoArray[index + 3] = 1
        }
    }

    info = new THREE.DataTexture(infoArray, size, size, THREE.RGBAFormat, THREE.FloatType)
    info.magFilter = THREE.NearestFilter
    info.minFilter = THREE.NearestFilter
    info.needsUpdate = true

    fboMaterial.uniforms.uInfo.value = info

    fboMesh = new THREE.Mesh(geometry, fboMaterial)
    fboScene.add(fboMesh)

    renderer.setRenderTarget(fbo)
    renderer.render(fboScene, fboCamera)
    renderer.setRenderTarget(fbo1)
    renderer.render(fboScene, fboCamera)
}

let material: THREE.ShaderMaterial
let count
let points

function addObjects() {
    material = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: {
            time: { value: 0 },
            uPositions: { value: null },
            resolution: { value: new THREE.Vector4() },
        },
        transparent: true,
        fragmentShader,
        vertexShader: vertexParticles,
    })

    count = size ** 2
    let geometry = new THREE.BufferGeometry()
    let positions = new Float32Array(count * 3)
    let uv = new Float32Array(count * 2)

    for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
            let index = (i + j * size) * 4
            positions[index * 3 + 0] = Math.random()
            positions[index * 3 + 1] = Math.random()
            positions[index * 3 + 2] = 0
            uv[index * 2 + 0] = i / size
            uv[index * 2 + 1] = j / size
        }
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))

    material.uniforms.uPositions.value = fboTexture
    points = new THREE.Points(geometry, material)
    scene.add(points)
}

function animate() {
    requestAnimationFrame(animate)

    render()
}

function render() {
    time += 0.05
    material.uniforms.time.value = time
    fboMaterial.uniforms.time.value = time

    fboMaterial.uniforms.uPositions.value = fbo1.texture
    material.uniforms.uPositions.value = fbo.texture

    renderer.setRenderTarget(fbo)
    renderer.render(fboScene, fboCamera)
    renderer.setRenderTarget(null)
    renderer.render(scene, camera)

    // Swap render targets
    let temp = fbo
    fbo = fbo1
    fbo1 = temp
}

setupFbo()
addObjects()
setupEvents()
animate()
