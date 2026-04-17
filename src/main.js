import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

class ObjectTemplateManager {
    constructor() {
        this.templates = this.loadTemplates();
        this.currentTemplate = null;
        this.parts = [];
    }

    loadTemplates() {
        const saved = localStorage.getItem('physicsTemplates');
        return saved ? JSON.parse(saved) : [];
    }

    saveTemplates() {
        localStorage.setItem('physicsTemplates', JSON.stringify(this.templates));
    }

    createTemplate(config) {
        return {
            id: Date.now().toString(),
            name: config.name || '未命名模板',
            geometryType: config.geometryType || 'box',
            size: config.size || { x: 1, y: 1, z: 1 },
            color: config.color || '#9c27b0',
            materialType: config.materialType || 'standard',
            mass: config.mass || 1,
            velocity: config.velocity || { x: 0, y: 0, z: 0 },
            parts: config.parts || []
        };
    }

    saveTemplate(template) {
        const existing = this.templates.findIndex(t => t.id === template.id);
        if (existing >= 0) {
            this.templates[existing] = template;
        } else {
            this.templates.push(template);
        }
        this.saveTemplates();
    }

    deleteTemplate(id) {
        this.templates = this.templates.filter(t => t.id !== id);
        this.saveTemplates();
    }

    getTemplate(id) {
        return this.templates.find(t => t.id === id);
    }

    createGeometry(template) {
        let geometry;
        const { geometryType, size } = template;

        switch (geometryType) {
            case 'sphere':
                geometry = new THREE.SphereGeometry(size.x / 2, 32, 32);
                break;
            case 'box':
                geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
                break;
            case 'cylinder':
                geometry = new THREE.CylinderGeometry(size.x / 2, size.x / 2, size.y, 32);
                break;
            case 'cone':
                geometry = new THREE.ConeGeometry(size.x / 2, size.y, 32);
                break;
            case 'torus':
                geometry = new THREE.TorusGeometry(size.x / 2, size.z / 4, 16, 32);
                break;
            case 'combined':
                return this.createCombinedGeometry(template.parts);
            default:
                geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
        }

        return geometry;
    }

    createCombinedGeometry(parts) {
        const geometries = [];
        
        parts.forEach(part => {
            let geo;
            switch (part.type) {
                case 'sphere':
                    geo = new THREE.SphereGeometry(part.size / 2, 16, 16);
                    break;
                case 'box':
                    geo = new THREE.BoxGeometry(part.size, part.size, part.size);
                    break;
                case 'cylinder':
                    geo = new THREE.CylinderGeometry(part.size / 2, part.size / 2, part.size, 16);
                    break;
                default:
                    geo = new THREE.BoxGeometry(part.size, part.size, part.size);
            }
            
            geo.translate(part.offset.x, part.offset.y, part.offset.z);
            geometries.push(geo);
        });

        const mergedGeometry = new THREE.BufferGeometry();
        const positions = [];
        const normals = [];
        const uvs = [];

        geometries.forEach(geo => {
            const posAttr = geo.getAttribute('position');
            const normAttr = geo.getAttribute('normal');
            const uvAttr = geo.getAttribute('uv');

            for (let i = 0; i < posAttr.count; i++) {
                positions.push(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
                normals.push(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
                if (uvAttr) {
                    uvs.push(uvAttr.getX(i), uvAttr.getY(i));
                }
            }
        });

        mergedGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        mergedGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        if (uvs.length > 0) {
            mergedGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        }

        return mergedGeometry;
    }

    createMaterial(template) {
        const color = new THREE.Color(template.color);
        const materialConfig = {
            color: color,
            emissive: color,
            emissiveIntensity: 0.2
        };

        switch (template.materialType) {
            case 'metallic':
                materialConfig.metalness = 0.8;
                materialConfig.roughness = 0.2;
                return new THREE.MeshStandardMaterial(materialConfig);
            case 'glass':
                materialConfig.transparent = true;
                materialConfig.opacity = 0.5;
                materialConfig.metalness = 0.1;
                materialConfig.roughness = 0.1;
                return new THREE.MeshPhysicalMaterial(materialConfig);
            case 'rubber':
                materialConfig.metalness = 0;
                materialConfig.roughness = 0.9;
                return new THREE.MeshStandardMaterial(materialConfig);
            default:
                return new THREE.MeshPhongMaterial(materialConfig);
        }
    }

    createMesh(template, position = new THREE.Vector3(0, 5, 0)) {
        const geometry = this.createGeometry(template);
        const material = this.createMaterial(template);
        const mesh = new THREE.Mesh(geometry, material);
        
        mesh.position.copy(position);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const boundingBox = new THREE.Box3().setFromObject(mesh);
        const boundingSize = new THREE.Vector3();
        boundingBox.getSize(boundingSize);
        const radius = Math.max(boundingSize.x, boundingSize.y, boundingSize.z) / 2;

        mesh.userData = {
            velocity: new THREE.Vector3(
                template.velocity.x,
                template.velocity.y,
                template.velocity.z
            ),
            angularVelocity: new THREE.Vector3(
                Math.random() * 0.1,
                Math.random() * 0.1,
                Math.random() * 0.1
            ),
            mass: template.mass,
            radius: radius,
            type: template.geometryType,
            templateId: template.id
        };

        return mesh;
    }

    addPart(type, size = 1, offset = { x: 0, y: 0, z: 0 }) {
        this.parts.push({ type, size, offset });
        return this.parts.length - 1;
    }

    removePart(index) {
        this.parts.splice(index, 1);
    }

    clearParts() {
        this.parts = [];
    }
}

class RecordingSystem {
    constructor() {
        this.clips = this.loadClips();
        this.currentClip = null;
        this.isRecording = false;
        this.isPlayback = false;
        this.isPaused = false;
        this.recordStartTime = 0;
        this.playbackStartTime = 0;
        this.playbackProgress = 0;
        this.playbackSpeed = 1;
        this.frames = [];
        this.keyframes = [];
        this.recordInterval = null;
        this.playbackAnimationId = null;
    }

    loadClips() {
        const saved = localStorage.getItem('physicsClips');
        return saved ? JSON.parse(saved) : [];
    }

    saveClips() {
        localStorage.setItem('physicsClips', JSON.stringify(this.clips));
    }

    startRecording() {
        this.isRecording = true;
        this.frames = [];
        this.keyframes = [];
        this.recordStartTime = performance.now();
    }

    stopRecording() {
        this.isRecording = false;
        if (this.frames.length > 0) {
            const clip = {
                id: Date.now().toString(),
                name: `录制 ${new Date().toLocaleString()}`,
                duration: this.frames[this.frames.length - 1].time,
                frames: this.frames,
                keyframes: this.keyframes
            };
            this.clips.push(clip);
            this.saveClips();
            return clip;
        }
        return null;
    }

    recordFrame(objects) {
        if (!this.isRecording) return;

        const time = (performance.now() - this.recordStartTime) / 1000;
        const frame = {
            time: time,
            objects: objects.map(obj => ({
                position: {
                    x: obj.position.x,
                    y: obj.position.y,
                    z: obj.position.z
                },
                rotation: {
                    x: obj.rotation.x,
                    y: obj.rotation.y,
                    z: obj.rotation.z
                },
                velocity: obj.userData.velocity ? {
                    x: obj.userData.velocity.x,
                    y: obj.userData.velocity.y,
                    z: obj.userData.velocity.z
                } : null
            }))
        };

        this.frames.push(frame);
    }

    addKeyframe(note = '') {
        if (!this.isRecording) return null;

        const time = (performance.now() - this.recordStartTime) / 1000;
        const keyframe = {
            time: time,
            note: note
        };
        this.keyframes.push(keyframe);
        return keyframe;
    }

    loadClip(clipId) {
        this.currentClip = this.clips.find(c => c.id === clipId);
        return this.currentClip;
    }

    deleteClip(clipId) {
        this.clips = this.clips.filter(c => c.id !== clipId);
        this.saveClips();
        if (this.currentClip && this.currentClip.id === clipId) {
            this.currentClip = null;
        }
    }

    startPlayback() {
        if (!this.currentClip) return;
        
        this.isPlayback = true;
        this.isPaused = false;
        this.playbackStartTime = performance.now();
        this.playbackProgress = 0;
    }

    pausePlayback() {
        this.isPaused = !this.isPaused;
        if (!this.isPaused) {
            this.playbackStartTime = performance.now() - this.playbackProgress * 1000 / this.playbackSpeed;
        }
    }

    stopPlayback() {
        this.isPlayback = false;
        this.isPaused = false;
        this.playbackProgress = 0;
    }

    seekTo(progress) {
        if (!this.currentClip) return;
        
        this.playbackProgress = progress;
        this.playbackStartTime = performance.now() - progress * 1000 / this.playbackSpeed;
    }

    getPlaybackTime() {
        if (!this.currentClip) return 0;

        if (this.isPaused) {
            return this.playbackProgress;
        }

        const elapsed = (performance.now() - this.playbackStartTime) * this.playbackSpeed / 1000;
        this.playbackProgress = Math.min(elapsed, this.currentClip.duration);

        if (this.playbackProgress >= this.currentClip.duration) {
            this.stopPlayback();
        }

        return this.playbackProgress;
    }

    getFrameAtTime(time) {
        if (!this.currentClip || this.currentClip.frames.length === 0) return null;

        const frames = this.currentClip.frames;
        let frameIndex = 0;

        for (let i = 0; i < frames.length; i++) {
            if (frames[i].time <= time) {
                frameIndex = i;
            } else {
                break;
            }
        }

        return frames[frameIndex];
    }

    interpolateFrames(time) {
        if (!this.currentClip || this.currentClip.frames.length === 0) return null;

        const frames = this.currentClip.frames;
        
        if (frames.length === 1) return frames[0];

        let prevFrame = frames[0];
        let nextFrame = frames[0];

        for (let i = 0; i < frames.length - 1; i++) {
            if (frames[i].time <= time && frames[i + 1].time >= time) {
                prevFrame = frames[i];
                nextFrame = frames[i + 1];
                break;
            }
        }

        if (prevFrame === nextFrame) return prevFrame;

        const t = (time - prevFrame.time) / (nextFrame.time - prevFrame.time);

        return {
            time: time,
            objects: prevFrame.objects.map((obj, index) => {
                const nextObj = nextFrame.objects[index];
                return {
                    position: {
                        x: obj.position.x + (nextObj.position.x - obj.position.x) * t,
                        y: obj.position.y + (nextObj.position.y - obj.position.y) * t,
                        z: obj.position.z + (nextObj.position.z - obj.position.z) * t
                    },
                    rotation: {
                        x: obj.rotation.x + (nextObj.rotation.x - obj.rotation.x) * t,
                        y: obj.rotation.y + (nextObj.rotation.y - obj.rotation.y) * t,
                        z: obj.rotation.z + (nextObj.rotation.z - obj.rotation.z) * t
                    }
                };
            })
        };
    }

    exportClip(clipId) {
        const clip = this.clips.find(c => c.id === clipId);
        if (!clip) return null;

        const dataStr = JSON.stringify(clip, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = `physics-clip-${clipId}.json`;
        a.click();
        
        URL.revokeObjectURL(url);
    }

    importClip(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const clip = JSON.parse(e.target.result);
                    clip.id = Date.now().toString();
                    this.clips.push(clip);
                    this.saveClips();
                    resolve(clip);
                } catch (error) {
                    reject(error);
                }
            };
            reader.onerror = reject;
            reader.readAsText(file);
        });
    }

    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        const ms = Math.floor((seconds % 1) * 1000);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
    }
}

class PhysicsSimulator {
    constructor() {
        this.container = document.getElementById('container');
        this.objects = [];
        this.sceneType = 'falling';
        this.gravity = 20;
        this.bounce = 0.7;
        this.friction = 0.3;
        this.objectCount = 20;
        this.isPaused = false;
        this.collisionCount = 0;
        this.clock = new THREE.Clock();
        this.frameCount = 0;
        this.lastTime = performance.now();
        
        this.templateManager = new ObjectTemplateManager();
        this.recordingSystem = new RecordingSystem();
        
        this.init();
        this.createScene();
        this.setupEventListeners();
        this.setupTemplatePanel();
        this.setupRecordPanel();
        this.updateTemplateList();
        this.updateClipList();
        this.animate();
    }
    
    init() {
        this.scene = new THREE.Scene();
        
        this.camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        this.camera.position.set(30, 25, 30);
        
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setClearColor(0x0a0a1a);
        this.renderer.shadowMap.enabled = true;
        this.container.appendChild(this.renderer.domElement);
        
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(20, 40, 20);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        this.scene.add(directionalLight);
        
        window.addEventListener('resize', () => this.onWindowResize());
    }
    
    createScene() {
        this.clearObjects();
        this.collisionCount = 0;
        
        const creators = {
            falling: () => this.createFallingScene(),
            collision: () => this.createCollisionScene(),
            domino: () => this.createDominoScene(),
            pendulum: () => this.createPendulumScene(),
            custom: () => this.createCustomScene()
        };
        
        creators[this.sceneType]();
        this.updateInfo();
    }

    createCustomScene() {
        this.createGround();
        
        if (this.templateManager.templates.length > 0) {
            const template = this.templateManager.templates[0];
            const mesh = this.templateManager.createMesh(template);
            mesh.position.set(0, 10, 0);
            this.objects.push(mesh);
            this.scene.add(mesh);
        } else {
            const defaultTemplate = this.templateManager.createTemplate({
                name: '默认物体',
                geometryType: 'box',
                size: { x: 2, y: 2, z: 2 },
                color: '#9c27b0',
                mass: 5,
                velocity: { x: 0, y: 0, z: 0 }
            });
            const mesh = this.templateManager.createMesh(defaultTemplate);
            mesh.position.set(0, 10, 0);
            this.objects.push(mesh);
            this.scene.add(mesh);
        }
    }
    
    createFallingScene() {
        this.createGround();
        
        for (let i = 0; i < this.objectCount; i++) {
            const type = Math.random() > 0.5 ? 'sphere' : 'box';
            const size = Math.random() * 1.5 + 0.5;
            
            const geometry = type === 'sphere' 
                ? new THREE.SphereGeometry(size, 16, 16)
                : new THREE.BoxGeometry(size * 1.5, size * 1.5, size * 1.5);
            
            const color = new THREE.Color().setHSL(Math.random(), 0.7, 0.5);
            const material = new THREE.MeshPhongMaterial({
                color: color,
                emissive: color,
                emissiveIntensity: 0.2
            });
            
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(
                (Math.random() - 0.5) * 20,
                Math.random() * 20 + 10,
                (Math.random() - 0.5) * 20
            );
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            
            const physics = {
                velocity: new THREE.Vector3(
                    (Math.random() - 0.5) * 2,
                    0,
                    (Math.random() - 0.5) * 2
                ),
                angularVelocity: new THREE.Vector3(
                    Math.random() * 0.1,
                    Math.random() * 0.1,
                    Math.random() * 0.1
                ),
                mass: size * size * size,
                radius: type === 'sphere' ? size : size * 1.5 * 0.866,
                type: type
            };
            
            mesh.userData = physics;
            this.objects.push(mesh);
            this.scene.add(mesh);
        }
    }
    
    createCollisionScene() {
        this.createGround();
        
        for (let i = 0; i < this.objectCount; i++) {
            const size = Math.random() * 1 + 0.5;
            const geometry = new THREE.SphereGeometry(size, 16, 16);
            const color = new THREE.Color().setHSL(Math.random(), 0.7, 0.5);
            const material = new THREE.MeshPhongMaterial({
                color: color,
                emissive: color,
                emissiveIntensity: 0.2
            });
            
            const mesh = new THREE.Mesh(geometry, material);
            const angle = (i / this.objectCount) * Math.PI * 2;
            const radius = 8 + Math.random() * 5;
            
            mesh.position.set(
                Math.cos(angle) * radius,
                size + 1,
                Math.sin(angle) * radius
            );
            mesh.castShadow = true;
            
            const speed = 5 + Math.random() * 5;
            mesh.userData = {
                velocity: new THREE.Vector3(
                    -Math.sin(angle) * speed,
                    0,
                    Math.cos(angle) * speed
                ),
                angularVelocity: new THREE.Vector3(0, 0, 0),
                mass: size * size * size,
                radius: size,
                type: 'sphere'
            };
            
            this.objects.push(mesh);
            this.scene.add(mesh);
        }
    }
    
    createDominoScene() {
        this.createGround();
        
        const count = Math.min(this.objectCount, 30);
        const spacing = 1.5;
        
        for (let i = 0; i < count; i++) {
            const geometry = new THREE.BoxGeometry(0.3, 2, 1);
            const color = new THREE.Color().setHSL(i / count, 0.7, 0.5);
            const material = new THREE.MeshPhongMaterial({
                color: color,
                emissive: color,
                emissiveIntensity: 0.2
            });
            
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(i * spacing - count * spacing / 2, 1, 0);
            mesh.castShadow = true;
            
            mesh.userData = {
                velocity: new THREE.Vector3(0, 0, 0),
                angularVelocity: new THREE.Vector3(0, 0, 0),
                mass: 1,
                radius: 1,
                type: 'domino',
                fallen: false
            };
            
            if (i === 0) {
                mesh.rotation.z = 0.3;
                mesh.userData.angularVelocity.z = 0.02;
            }
            
            this.objects.push(mesh);
            this.scene.add(mesh);
        }
    }
    
    createPendulumScene() {
        this.createGround();
        
        const count = Math.min(this.objectCount, 15);
        const spacing = 1.2;
        
        for (let i = 0; i < count; i++) {
            const geometry = new THREE.SphereGeometry(0.5, 16, 16);
            const color = new THREE.Color().setHSL(i / count, 0.7, 0.5);
            const material = new THREE.MeshPhongMaterial({
                color: color,
                emissive: color,
                emissiveIntensity: 0.2
            });
            
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(i * spacing - count * spacing / 2, -8, 0);
            mesh.castShadow = true;
            
            const pivot = new THREE.Object3D();
            pivot.position.set(i * spacing - count * spacing / 2, 5, 0);
            pivot.add(mesh);
            
            if (i === 0) {
                pivot.rotation.z = Math.PI / 4;
            }
            
            mesh.userData = {
                velocity: new THREE.Vector3(0, 0, 0),
                angularVelocity: new THREE.Vector3(0, 0, 0),
                mass: 1,
                radius: 0.5,
                type: 'pendulum',
                pivot: pivot,
                length: 13
            };
            
            this.objects.push(mesh);
            this.scene.add(pivot);
        }
    }
    
    createGround() {
        const geometry = new THREE.PlaneGeometry(50, 50);
        const material = new THREE.MeshPhongMaterial({
            color: 0x333333,
            side: THREE.DoubleSide
        });
        
        this.ground = new THREE.Mesh(geometry, material);
        this.ground.rotation.x = -Math.PI / 2;
        this.ground.receiveShadow = true;
        this.scene.add(this.ground);
    }
    
    updatePhysics(deltaTime) {
        if (this.isPaused && !this.recordingSystem.isPlayback) return;

        if (this.recordingSystem.isPlayback && this.recordingSystem.currentClip) {
            this.updatePlayback();
            return;
        }
        
        const dt = Math.min(deltaTime, 0.02);
        
        for (const obj of this.objects) {
            const physics = obj.userData;
            
            if (physics.type === 'pendulum') {
                this.updatePendulum(obj, dt);
                continue;
            }
            
            if (physics.type === 'domino') {
                this.updateDomino(obj, dt);
            }
            
            physics.velocity.y -= this.gravity * dt;
            
            obj.position.add(physics.velocity.clone().multiplyScalar(dt));
            
            obj.rotation.x += physics.angularVelocity.x;
            obj.rotation.y += physics.angularVelocity.y;
            obj.rotation.z += physics.angularVelocity.z;
            
            if (obj.position.y - physics.radius < 0) {
                obj.position.y = physics.radius;
                physics.velocity.y *= -this.bounce;
                physics.velocity.x *= (1 - this.friction);
                physics.velocity.z *= (1 - this.friction);
                this.collisionCount++;
            }
            
            if (Math.abs(obj.position.x) > 24) {
                obj.position.x = Math.sign(obj.position.x) * 24;
                physics.velocity.x *= -this.bounce;
            }
            
            if (Math.abs(obj.position.z) > 24) {
                obj.position.z = Math.sign(obj.position.z) * 24;
                physics.velocity.z *= -this.bounce;
            }
        }
        
        this.checkCollisions();
        
        if (this.recordingSystem.isRecording) {
            this.recordingSystem.recordFrame(this.objects);
            this.updateRecordDuration();
        }
        
        this.updateInfo();
    }

    updatePlayback() {
        const time = this.recordingSystem.getPlaybackTime();
        const frame = this.recordingSystem.interpolateFrames(time);

        if (frame) {
            frame.objects.forEach((objData, index) => {
                if (this.objects[index]) {
                    this.objects[index].position.set(
                        objData.position.x,
                        objData.position.y,
                        objData.position.z
                    );
                    this.objects[index].rotation.set(
                        objData.rotation.x,
                        objData.rotation.y,
                        objData.rotation.z
                    );
                }
            });
        }

        this.updatePlaybackUI();
    }

    updatePlaybackUI() {
        const time = this.recordingSystem.playbackProgress;
        const duration = this.recordingSystem.currentClip ? this.recordingSystem.currentClip.duration : 0;
        
        document.getElementById('currentTime').textContent = this.recordingSystem.formatTime(time);
        
        if (duration > 0) {
            const progress = (time / duration) * 100;
            document.getElementById('playbackProgress').value = progress;
        }
    }
    
    updatePendulum(obj, dt) {
        const physics = obj.userData;
        const pivot = physics.pivot;
        
        const angularAcceleration = -(this.gravity / physics.length) * Math.sin(pivot.rotation.z);
        physics.angularVelocity.z += angularAcceleration * dt;
        physics.angularVelocity.z *= 0.999;
        pivot.rotation.z += physics.angularVelocity.z * dt;
    }
    
    updateDomino(obj, dt) {
        const physics = obj.userData;
        
        if (Math.abs(obj.rotation.z) > 0.1) {
            physics.angularVelocity.z += 0.001 * this.gravity * dt;
        }
        
        if (Math.abs(obj.rotation.z) > Math.PI / 2) {
            obj.rotation.z = Math.sign(obj.rotation.z) * Math.PI / 2;
            physics.angularVelocity.z = 0;
            physics.fallen = true;
        }
    }
    
    checkCollisions() {
        for (let i = 0; i < this.objects.length; i++) {
            for (let j = i + 1; j < this.objects.length; j++) {
                const obj1 = this.objects[i];
                const obj2 = this.objects[j];
                
                if (obj1.userData.type === 'pendulum' || obj2.userData.type === 'pendulum') continue;
                
                const dist = obj1.position.distanceTo(obj2.position);
                const minDist = obj1.userData.radius + obj2.userData.radius;
                
                if (dist < minDist) {
                    this.resolveCollision(obj1, obj2, dist, minDist);
                    this.collisionCount++;
                }
            }
        }
    }
    
    resolveCollision(obj1, obj2, dist, minDist) {
        const normal = obj2.position.clone().sub(obj1.position).normalize();
        
        const overlap = minDist - dist;
        obj1.position.sub(normal.clone().multiplyScalar(overlap * 0.5));
        obj2.position.add(normal.clone().multiplyScalar(overlap * 0.5));
        
        const relVel = obj1.userData.velocity.clone().sub(obj2.userData.velocity);
        const velAlongNormal = relVel.dot(normal);
        
        if (velAlongNormal > 0) return;
        
        const m1 = obj1.userData.mass;
        const m2 = obj2.userData.mass;
        
        const impulse = (-(1 + this.bounce) * velAlongNormal) / (1/m1 + 1/m2);
        
        obj1.userData.velocity.add(normal.clone().multiplyScalar(impulse / m1));
        obj2.userData.velocity.sub(normal.clone().multiplyScalar(impulse / m2));
    }
    
    clearObjects() {
        for (const obj of this.objects) {
            if (obj.userData.pivot) {
                this.scene.remove(obj.userData.pivot);
            } else {
                this.scene.remove(obj);
            }
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) obj.material.dispose();
        }
        this.objects = [];
        
        if (this.ground) {
            this.scene.remove(this.ground);
            this.ground.geometry.dispose();
            this.ground.material.dispose();
        }
    }
    
    addObject() {
        const type = Math.random() > 0.5 ? 'sphere' : 'box';
        const size = Math.random() * 1.5 + 0.5;
        
        const geometry = type === 'sphere' 
            ? new THREE.SphereGeometry(size, 16, 16)
            : new THREE.BoxGeometry(size * 1.5, size * 1.5, size * 1.5);
        
        const color = new THREE.Color().setHSL(Math.random(), 0.7, 0.5);
        const material = new THREE.MeshPhongMaterial({
            color: color,
            emissive: color,
            emissiveIntensity: 0.2
        });
        
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(
            (Math.random() - 0.5) * 10,
            20,
            (Math.random() - 0.5) * 10
        );
        mesh.castShadow = true;
        
        mesh.userData = {
            velocity: new THREE.Vector3(0, 0, 0),
            angularVelocity: new THREE.Vector3(
                Math.random() * 0.1,
                Math.random() * 0.1,
                Math.random() * 0.1
            ),
            mass: size * size * size,
            radius: type === 'sphere' ? size : size * 1.5 * 0.866,
            type: type
        };
        
        this.objects.push(mesh);
        this.scene.add(mesh);
        this.updateInfo();
    }

    addCustomObject() {
        const templateSelect = document.getElementById('savedTemplates');
        const templateId = templateSelect.value;
        
        let template;
        if (templateId) {
            template = this.templateManager.getTemplate(templateId);
        } else {
            template = this.getCurrentTemplateConfig();
        }

        if (!template) return;

        const mesh = this.templateManager.createMesh(template);
        mesh.position.set(
            (Math.random() - 0.5) * 10,
            15,
            (Math.random() - 0.5) * 10
        );
        
        this.objects.push(mesh);
        this.scene.add(mesh);
        this.updateInfo();
    }

    getCurrentTemplateConfig() {
        return this.templateManager.createTemplate({
            name: document.getElementById('templateName').value || '未命名模板',
            geometryType: document.getElementById('geometryType').value,
            size: {
                x: parseFloat(document.getElementById('sizeX').value),
                y: parseFloat(document.getElementById('sizeY').value),
                z: parseFloat(document.getElementById('sizeZ').value)
            },
            color: document.getElementById('materialColor').value,
            materialType: document.getElementById('materialType').value,
            mass: parseFloat(document.getElementById('objectMass').value),
            velocity: {
                x: parseFloat(document.getElementById('velocityX').value),
                y: parseFloat(document.getElementById('velocityY').value),
                z: parseFloat(document.getElementById('velocityZ').value)
            },
            parts: [...this.templateManager.parts]
        });
    }
    
    setupEventListeners() {
        document.getElementById('scene').addEventListener('change', (e) => {
            this.sceneType = e.target.value;
            this.createScene();
        });
        
        document.getElementById('gravity').addEventListener('input', (e) => {
            this.gravity = parseFloat(e.target.value);
        });
        
        document.getElementById('bounce').addEventListener('input', (e) => {
            this.bounce = parseFloat(e.target.value);
        });
        
        document.getElementById('friction').addEventListener('input', (e) => {
            this.friction = parseFloat(e.target.value);
        });
        
        document.getElementById('objectCount').addEventListener('input', (e) => {
            this.objectCount = parseInt(e.target.value);
        });
        
        document.getElementById('objectCount').addEventListener('change', () => {
            this.createScene();
        });
        
        document.getElementById('resetBtn').addEventListener('click', () => {
            this.recordingSystem.stopPlayback();
            this.createScene();
        });
        
        document.getElementById('pauseBtn').addEventListener('click', (e) => {
            this.isPaused = !this.isPaused;
            e.target.classList.toggle('active');
        });
        
        document.getElementById('addObjectBtn').addEventListener('click', () => {
            this.addObject();
        });

        document.getElementById('toggleTemplateBtn').addEventListener('click', () => {
            const panel = document.getElementById('templatePanel');
            panel.classList.toggle('hidden');
            document.getElementById('recordPanel').classList.add('hidden');
        });

        document.getElementById('toggleRecordBtn').addEventListener('click', () => {
            const panel = document.getElementById('recordPanel');
            panel.classList.toggle('hidden');
            document.getElementById('templatePanel').classList.add('hidden');
        });
    }

    setupTemplatePanel() {
        document.getElementById('closeTemplatePanel').addEventListener('click', () => {
            document.getElementById('templatePanel').classList.add('hidden');
        });

        const geometryType = document.getElementById('geometryType');
        geometryType.addEventListener('change', (e) => {
            const combined = document.getElementById('combinedGeometry');
            const params = document.getElementById('geometryParams');
            
            if (e.target.value === 'combined') {
                combined.classList.remove('hidden');
                params.classList.add('hidden');
            } else {
                combined.classList.add('hidden');
                params.classList.remove('hidden');
            }
        });

        ['sizeX', 'sizeY', 'sizeZ', 'objectMass', 'velocityX', 'velocityY', 'velocityZ'].forEach(id => {
            const input = document.getElementById(id);
            const valueSpan = document.getElementById(id + 'Value');
            
            input.addEventListener('input', () => {
                if (valueSpan) {
                    valueSpan.textContent = input.value;
                }
            });
        });

        document.getElementById('addPartBtn').addEventListener('click', () => {
            const types = ['sphere', 'box', 'cylinder'];
            const type = types[Math.floor(Math.random() * types.length)];
            const size = 0.5 + Math.random() * 0.5;
            const offset = {
                x: (Math.random() - 0.5) * 2,
                y: (Math.random() - 0.5) * 2,
                z: (Math.random() - 0.5) * 2
            };
            
            this.templateManager.addPart(type, size, offset);
            this.updatePartsList();
        });

        document.getElementById('previewTemplateBtn').addEventListener('click', () => {
            const config = this.getCurrentTemplateConfig();
            const mesh = this.templateManager.createMesh(config);
            
            this.clearObjects();
            this.createGround();
            
            mesh.position.set(0, 5, 0);
            this.objects.push(mesh);
            this.scene.add(mesh);
            this.updateInfo();
        });

        document.getElementById('saveTemplateBtn').addEventListener('click', () => {
            const config = this.getCurrentTemplateConfig();
            const template = this.templateManager.createTemplate(config);
            this.templateManager.saveTemplate(template);
            this.updateTemplateList();
        });

        document.getElementById('loadTemplateBtn').addEventListener('click', () => {
            const templateId = document.getElementById('savedTemplates').value;
            if (!templateId) return;

            const template = this.templateManager.getTemplate(templateId);
            if (!template) return;

            document.getElementById('templateName').value = template.name;
            document.getElementById('geometryType').value = template.geometryType;
            document.getElementById('sizeX').value = template.size.x;
            document.getElementById('sizeY').value = template.size.y;
            document.getElementById('sizeZ').value = template.size.z;
            document.getElementById('materialColor').value = template.color;
            document.getElementById('materialType').value = template.materialType;
            document.getElementById('objectMass').value = template.mass;
            document.getElementById('velocityX').value = template.velocity.x;
            document.getElementById('velocityY').value = template.velocity.y;
            document.getElementById('velocityZ').value = template.velocity.z;

            ['sizeX', 'sizeY', 'sizeZ', 'objectMass', 'velocityX', 'velocityY', 'velocityZ'].forEach(id => {
                const valueSpan = document.getElementById(id + 'Value');
                if (valueSpan) {
                    valueSpan.textContent = document.getElementById(id).value;
                }
            });

            if (template.geometryType === 'combined') {
                document.getElementById('combinedGeometry').classList.remove('hidden');
                document.getElementById('geometryParams').classList.add('hidden');
                this.templateManager.parts = [...(template.parts || [])];
                this.updatePartsList();
            }
        });

        document.getElementById('deleteTemplateBtn').addEventListener('click', () => {
            const templateId = document.getElementById('savedTemplates').value;
            if (!templateId) return;

            this.templateManager.deleteTemplate(templateId);
            this.updateTemplateList();
        });

        document.getElementById('addCustomObjectBtn').addEventListener('click', () => {
            if (this.sceneType !== 'custom') {
                this.sceneType = 'custom';
                document.getElementById('scene').value = 'custom';
                this.createScene();
            }
            this.addCustomObject();
        });
    }

    setupRecordPanel() {
        document.getElementById('closeRecordPanel').addEventListener('click', () => {
            document.getElementById('recordPanel').classList.add('hidden');
        });

        document.getElementById('startRecordBtn').addEventListener('click', () => {
            this.recordingSystem.startRecording();
            document.getElementById('startRecordBtn').classList.add('hidden');
            document.getElementById('stopRecordBtn').classList.remove('hidden');
            document.getElementById('recordIndicator').classList.remove('hidden');
            document.getElementById('recordStatus').textContent = '录制中...';
            document.getElementById('recordStatus').style.color = '#f44336';
            
            if (this.isPaused) {
                this.isPaused = false;
                document.getElementById('pauseBtn').classList.add('active');
            }
        });

        document.getElementById('stopRecordBtn').addEventListener('click', () => {
            const clip = this.recordingSystem.stopRecording();
            document.getElementById('startRecordBtn').classList.remove('hidden');
            document.getElementById('stopRecordBtn').classList.add('hidden');
            document.getElementById('recordIndicator').classList.add('hidden');
            document.getElementById('recordStatus').textContent = '录制完成';
            document.getElementById('recordStatus').style.color = '#4caf50';
            
            if (clip) {
                this.updateClipList();
                this.updateKeyframesList();
            }
        });

        document.getElementById('playClipBtn').addEventListener('click', () => {
            const clipId = document.getElementById('recordedClips').value;
            if (!clipId) return;

            if (this.recordingSystem.isPlayback) {
                this.recordingSystem.pausePlayback();
                const btn = document.getElementById('playPauseBtn');
                btn.textContent = this.recordingSystem.isPaused ? '▶' : '⏸';
                return;
            }

            this.recordingSystem.loadClip(clipId);
            this.recordingSystem.startPlayback();
            
            document.getElementById('playbackControls').classList.remove('hidden');
            this.isPaused = false;
            
            const playPauseBtn = document.getElementById('playPauseBtn');
            playPauseBtn.textContent = '⏸';
        });

        document.getElementById('deleteClipBtn').addEventListener('click', () => {
            const clipId = document.getElementById('recordedClips').value;
            if (!clipId) return;

            this.recordingSystem.deleteClip(clipId);
            this.updateClipList();
            document.getElementById('playbackControls').classList.add('hidden');
        });

        document.getElementById('rewindBtn').addEventListener('click', () => {
            const currentProgress = this.recordingSystem.playbackProgress;
            const duration = this.recordingSystem.currentClip ? this.recordingSystem.currentClip.duration : 0;
            const newProgress = Math.max(0, currentProgress - 1);
            this.recordingSystem.seekTo(newProgress);
        });

        document.getElementById('forwardBtn').addEventListener('click', () => {
            const currentProgress = this.recordingSystem.playbackProgress;
            const duration = this.recordingSystem.currentClip ? this.recordingSystem.currentClip.duration : 0;
            const newProgress = Math.min(duration, currentProgress + 1);
            this.recordingSystem.seekTo(newProgress);
        });

        document.getElementById('playPauseBtn').addEventListener('click', () => {
            this.recordingSystem.pausePlayback();
            const btn = document.getElementById('playPauseBtn');
            btn.textContent = this.recordingSystem.isPaused ? '▶' : '⏸';
        });

        document.getElementById('playbackSpeed').addEventListener('change', (e) => {
            this.recordingSystem.playbackSpeed = parseFloat(e.target.value);
        });

        document.getElementById('playbackProgress').addEventListener('input', (e) => {
            const duration = this.recordingSystem.currentClip ? this.recordingSystem.currentClip.duration : 0;
            const time = (e.target.value / 100) * duration;
            this.recordingSystem.seekTo(time);
        });

        document.getElementById('addKeyframeBtn').addEventListener('click', () => {
            if (!this.recordingSystem.isRecording) return;
            
            const note = document.getElementById('keyframeNote').value || '关键帧';
            const keyframe = this.recordingSystem.addKeyframe(note);
            
            if (keyframe) {
                this.showKeyframeMarker(keyframe);
                this.updateKeyframesList();
                document.getElementById('keyframeNote').value = '';
            }
        });

        document.getElementById('exportClipBtn').addEventListener('click', () => {
            const clipId = document.getElementById('recordedClips').value;
            if (clipId) {
                this.recordingSystem.exportClip(clipId);
            }
        });

        document.getElementById('importClipBtn').addEventListener('click', () => {
            document.getElementById('importClipFile').click();
        });

        document.getElementById('importClipFile').addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (file) {
                try {
                    await this.recordingSystem.importClip(file);
                    this.updateClipList();
                } catch (error) {
                    console.error('导入失败:', error);
                }
            }
        });

        document.getElementById('recordedClips').addEventListener('change', (e) => {
            const clipId = e.target.value;
            if (clipId) {
                this.recordingSystem.loadClip(clipId);
                this.updateKeyframesList();
            }
        });
    }

    updateTemplateList() {
        const select = document.getElementById('savedTemplates');
        select.innerHTML = '<option value="">-- 选择模板 --</option>';
        
        this.templateManager.templates.forEach(template => {
            const option = document.createElement('option');
            option.value = template.id;
            option.textContent = template.name;
            select.appendChild(option);
        });
    }

    updateClipList() {
        const select = document.getElementById('recordedClips');
        select.innerHTML = '<option value="">-- 选择片段 --</option>';
        
        this.recordingSystem.clips.forEach(clip => {
            const option = document.createElement('option');
            option.value = clip.id;
            option.textContent = `${clip.name} (${this.recordingSystem.formatTime(clip.duration)})`;
            select.appendChild(option);
        });
    }

    updatePartsList() {
        const list = document.getElementById('partsList');
        list.innerHTML = '';
        
        this.templateManager.parts.forEach((part, index) => {
            const item = document.createElement('div');
            item.className = 'part-item';
            item.innerHTML = `
                <span class="part-info">${part.type} (${part.size.toFixed(1)})</span>
                <button class="part-delete" data-index="${index}">×</button>
            `;
            list.appendChild(item);
        });

        list.querySelectorAll('.part-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const index = parseInt(e.target.dataset.index);
                this.templateManager.removePart(index);
                this.updatePartsList();
            });
        });
    }

    updateKeyframesList() {
        const list = document.getElementById('keyframesList');
        list.innerHTML = '';
        
        const keyframes = this.recordingSystem.currentClip 
            ? this.recordingSystem.currentClip.keyframes 
            : this.recordingSystem.keyframes;
        
        keyframes.forEach((kf, index) => {
            const item = document.createElement('div');
            item.className = 'keyframe-item';
            item.innerHTML = `
                <span class="keyframe-time">${this.recordingSystem.formatTime(kf.time)}</span>
                <span class="keyframe-note">${kf.note}</span>
                <button class="keyframe-delete" data-index="${index}">×</button>
            `;
            list.appendChild(item);
        });

        list.querySelectorAll('.keyframe-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const index = parseInt(e.target.dataset.index);
                if (this.recordingSystem.currentClip) {
                    this.recordingSystem.currentClip.keyframes.splice(index, 1);
                    this.recordingSystem.saveClips();
                } else {
                    this.recordingSystem.keyframes.splice(index, 1);
                }
                this.updateKeyframesList();
            });
        });
    }

    showKeyframeMarker(keyframe) {
        const marker = document.getElementById('keyframeMarker');
        marker.querySelector('.marker-time').textContent = this.recordingSystem.formatTime(keyframe.time);
        marker.querySelector('.marker-note').textContent = keyframe.note;
        marker.classList.remove('hidden');
        
        setTimeout(() => {
            marker.classList.add('hidden');
        }, 2000);
    }

    updateRecordDuration() {
        const duration = (performance.now() - this.recordingSystem.recordStartTime) / 1000;
        document.getElementById('recordDuration').textContent = this.recordingSystem.formatTime(duration);
    }
    
    updateInfo() {
        document.getElementById('objectInfo').textContent = `物体: ${this.objects.length}`;
        document.getElementById('collisionInfo').textContent = `碰撞: ${this.collisionCount}`;
    }
    
    updateFPS() {
        this.frameCount++;
        const currentTime = performance.now();
        
        if (currentTime - this.lastTime >= 1000) {
            document.getElementById('fps').textContent = `FPS: ${this.frameCount}`;
            this.frameCount = 0;
            this.lastTime = currentTime;
        }
    }
    
    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        const deltaTime = this.clock.getDelta();
        
        this.updatePhysics(deltaTime);
        this.controls.update();
        this.updateFPS();
        
        this.renderer.render(this.scene, this.camera);
    }
}

new PhysicsSimulator();
