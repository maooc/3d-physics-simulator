import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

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
        
        this.selectedGeometry = 'sphere';
        this.templates = JSON.parse(localStorage.getItem('physicsTemplates') || '[]');
        this.previewObject = null;
        
        this.isRecording = false;
        this.recordedFrames = [];
        this.isPlaying = false;
        this.playbackSpeed = 1;
        this.playbackFrame = 0;
        this.playbackStartTime = 0;
        this.keyframes = [];
        this.originalSceneState = null;
        
        this.init();
        this.createScene();
        this.setupEventListeners();
        this.initUI();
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
    
    initUI() {
        this.renderTemplateList();
        this.updateValueDisplays();
    }
    
    createScene() {
        this.clearObjects();
        this.collisionCount = 0;
        
        const creators = {
            falling: () => this.createFallingScene(),
            collision: () => this.createCollisionScene(),
            domino: () => this.createDominoScene(),
            pendulum: () => this.createPendulumScene()
        };
        
        creators[this.sceneType]();
        this.updateInfo();
    }
    
    createFallingScene() {
        this.createGround();
        
        for (let i = 0; i < this.objectCount; i++) {
            const type = Math.random() > 0.5 ? 'sphere' : 'box';
            const size = Math.random() * 1.5 + 0.5;
            this.createPhysicalObject(type, size, {
                x: (Math.random() - 0.5) * 20,
                y: Math.random() * 20 + 10,
                z: (Math.random() - 0.5) * 20
            }, {
                x: (Math.random() - 0.5) * 2,
                y: 0,
                z: (Math.random() - 0.5) * 2
            }, new THREE.Color().setHSL(Math.random(), 0.7, 0.5));
        }
    }
    
    createCollisionScene() {
        this.createGround();
        
        for (let i = 0; i < this.objectCount; i++) {
            const size = Math.random() * 1 + 0.5;
            const angle = (i / this.objectCount) * Math.PI * 2;
            const radius = 8 + Math.random() * 5;
            const speed = 5 + Math.random() * 5;
            
            this.createPhysicalObject('sphere', size, {
                x: Math.cos(angle) * radius,
                y: size + 1,
                z: Math.sin(angle) * radius
            }, {
                x: -Math.sin(angle) * speed,
                y: 0,
                z: Math.cos(angle) * speed
            }, new THREE.Color().setHSL(Math.random(), 0.7, 0.5));
        }
    }
    
    createDominoScene() {
        this.createGround();
        
        const count = Math.min(this.objectCount, 30);
        const spacing = 1.5;
        
        for (let i = 0; i < count; i++) {
            const obj = this.createPhysicalObject('box', 1, {
                x: i * spacing - count * spacing / 2,
                y: 1,
                z: 0
            }, { x: 0, y: 0, z: 0 }, new THREE.Color().setHSL(i / count, 0.7, 0.5), false, { x: 0.3, y: 2, z: 1 });
            
            obj.userData.type = 'domino';
            obj.userData.fallen = false;
            
            if (i === 0) {
                obj.rotation.z = 0.3;
                obj.userData.angularVelocity.z = 0.02;
            }
        }
    }
    
    createPendulumScene() {
        this.createGround();
        
        const count = Math.min(this.objectCount, 15);
        const spacing = 1.2;
        
        for (let i = 0; i < count; i++) {
            const obj = this.createPhysicalObject('sphere', 0.5, {
                x: 0,
                y: -13,
                z: 0
            }, { x: 0, y: 0, z: 0 }, new THREE.Color().setHSL(i / count, 0.7, 0.5));
            
            const pivot = new THREE.Object3D();
            pivot.position.set(i * spacing - count * spacing / 2, 5, 0);
            pivot.add(obj);
            
            if (i === 0) {
                pivot.rotation.z = Math.PI / 4;
            }
            
            obj.userData.type = 'pendulum';
            obj.userData.pivot = pivot;
            obj.userData.length = 13;
            
            this.scene.add(pivot);
        }
    }
    
    createPhysicalObject(type, size, position, velocity, color, addToScene = true, customSize = null) {
        let geometry;
        const sx = customSize ? customSize.x : size;
        const sy = customSize ? customSize.y : size;
        const sz = customSize ? customSize.z : size;
        
        switch (type) {
            case 'sphere':
                geometry = new THREE.SphereGeometry(size, 16, 16);
                break;
            case 'box':
                geometry = new THREE.BoxGeometry(sx, sy, sz);
                break;
            case 'cylinder':
                geometry = new THREE.CylinderGeometry(size * 0.5, size * 0.5, size, 16);
                break;
            case 'cone':
                geometry = new THREE.ConeGeometry(size * 0.5, size, 16);
                break;
            default:
                geometry = new THREE.SphereGeometry(size, 16, 16);
        }
        
        const material = new THREE.MeshPhongMaterial({
            color: color,
            emissive: color,
            emissiveIntensity: 0.2
        });
        
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(position.x, position.y, position.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        
        const mass = parseFloat(document.getElementById('mass')?.value || 1);
        const radius = Math.max(sx, sy, sz) * 0.866;
        
        mesh.userData = {
            velocity: new THREE.Vector3(velocity.x, velocity.y, velocity.z),
            angularVelocity: new THREE.Vector3(
                (Math.random() - 0.5) * 0.1,
                (Math.random() - 0.5) * 0.1,
                (Math.random() - 0.5) * 0.1
            ),
            mass: mass * size * size * size,
            radius: radius,
            type: type,
            geometryType: type
        };
        
        if (addToScene) {
            this.objects.push(mesh);
            this.scene.add(mesh);
        }
        
        return mesh;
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
        if (this.isPaused || this.isPlaying) return;
        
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
        this.updateInfo();
        
        if (this.isRecording) {
            this.recordFrame();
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
            obj.geometry.dispose();
            obj.material.dispose();
        }
        this.objects = [];
        
        if (this.ground) {
            this.scene.remove(this.ground);
            this.ground.geometry.dispose();
            this.ground.material.dispose();
        }
        
        this.removePreview();
    }
    
    previewCustomObject() {
        this.removePreview();
        
        const type = this.selectedGeometry;
        const sizeX = parseFloat(document.getElementById('sizeX').value);
        const sizeY = parseFloat(document.getElementById('sizeY').value);
        const sizeZ = parseFloat(document.getElementById('sizeZ').value);
        const color = new THREE.Color(document.getElementById('objectColor').value);
        
        this.previewObject = this.createPhysicalObject(type, 1, { x: 0, y: 10, z: 0 }, { x: 0, y: 0, z: 0 }, color, false, { x: sizeX, y: sizeY, z: sizeZ });
        this.scene.add(this.previewObject);
    }
    
    removePreview() {
        if (this.previewObject) {
            this.scene.remove(this.previewObject);
            this.previewObject.geometry.dispose();
            this.previewObject.material.dispose();
            this.previewObject = null;
        }
    }
    
    spawnCustomObject() {
        this.removePreview();
        
        const type = this.selectedGeometry;
        const sizeX = parseFloat(document.getElementById('sizeX').value);
        const sizeY = parseFloat(document.getElementById('sizeY').value);
        const sizeZ = parseFloat(document.getElementById('sizeZ').value);
        const velX = parseFloat(document.getElementById('velX').value);
        const velY = parseFloat(document.getElementById('velY').value);
        const velZ = parseFloat(document.getElementById('velZ').value);
        const color = new THREE.Color(document.getElementById('objectColor').value);
        
        const obj = this.createPhysicalObject(type, 1, { x: 0, y: 15, z: 0 }, { x: velX, y: velY, z: velZ }, color, true, { x: sizeX, y: sizeY, z: sizeZ });
        this.updateInfo();
    }
    
    saveTemplate() {
        const name = document.getElementById('templateName').value.trim() || '未命名模板';
        
        const template = {
            id: Date.now(),
            name: name,
            geometry: this.selectedGeometry,
            sizeX: parseFloat(document.getElementById('sizeX').value),
            sizeY: parseFloat(document.getElementById('sizeY').value),
            sizeZ: parseFloat(document.getElementById('sizeZ').value),
            mass: parseFloat(document.getElementById('mass').value),
            color: document.getElementById('objectColor').value,
            velX: parseFloat(document.getElementById('velX').value),
            velY: parseFloat(document.getElementById('velY').value),
            velZ: parseFloat(document.getElementById('velZ').value)
        };
        
        this.templates.push(template);
        localStorage.setItem('physicsTemplates', JSON.stringify(this.templates));
        this.renderTemplateList();
    }
    
    loadTemplate(id) {
        const template = this.templates.find(t => t.id === id);
        if (!template) return;
        
        document.getElementById('templateName').value = template.name;
        document.getElementById('sizeX').value = template.sizeX;
        document.getElementById('sizeY').value = template.sizeY;
        document.getElementById('sizeZ').value = template.sizeZ;
        document.getElementById('mass').value = template.mass;
        document.getElementById('objectColor').value = template.color;
        document.getElementById('velX').value = template.velX;
        document.getElementById('velY').value = template.velY;
        document.getElementById('velZ').value = template.velZ;
        
        this.selectedGeometry = template.geometry;
        document.querySelectorAll('.geo-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.geo === template.geometry);
        });
        
        this.updateValueDisplays();
    }
    
    spawnTemplate(id) {
        const template = this.templates.find(t => t.id === id);
        if (!template) return;
        
        const obj = this.createPhysicalObject(
            template.geometry,
            1,
            { x: (Math.random() - 0.5) * 10, y: 15, z: (Math.random() - 0.5) * 10 },
            { x: template.velX, y: template.velY, z: template.velZ },
            new THREE.Color(template.color),
            true,
            { x: template.sizeX, y: template.sizeY, z: template.sizeZ }
        );
        obj.userData.mass = template.mass;
        this.updateInfo();
    }
    
    deleteTemplate(id) {
        this.templates = this.templates.filter(t => t.id !== id);
        localStorage.setItem('physicsTemplates', JSON.stringify(this.templates));
        this.renderTemplateList();
    }
    
    renderTemplateList() {
        const container = document.getElementById('templateList');
        container.innerHTML = '';
        
        if (this.templates.length === 0) {
            container.innerHTML = '<div style="padding: 10px; text-align: center; color: #666; font-size: 12px;">暂无保存的模板</div>';
            return;
        }
        
        this.templates.forEach(template => {
            const item = document.createElement('div');
            item.className = 'template-item';
            item.innerHTML = `
                <span>${template.name}</span>
                <div>
                    <button class="spawn" data-id="${template.id}">生成</button>
                    <button class="load" data-id="${template.id}">加载</button>
                    <button class="delete" data-id="${template.id}">删除</button>
                </div>
            `;
            container.appendChild(item);
        });
    }
    
    startRecording() {
        this.isRecording = true;
        this.recordedFrames = [];
        this.keyframes = [];
        this.saveOriginalState();
        
        document.getElementById('recordBtn').classList.add('recording');
        document.getElementById('stopRecordBtn').disabled = false;
        document.getElementById('recordingStatus').textContent = '录制中...';
        document.getElementById('recordingStatus').classList.add('recording');
        document.getElementById('recordInfo').textContent = '⏺ 录制中';
        document.getElementById('recordInfo').classList.add('recording');
    }
    
    stopRecording() {
        this.isRecording = false;
        
        document.getElementById('recordBtn').classList.remove('recording');
        document.getElementById('stopRecordBtn').disabled = true;
        document.getElementById('recordingStatus').textContent = `录制完成: ${this.recordedFrames.length} 帧`;
        document.getElementById('recordingStatus').classList.remove('recording');
        document.getElementById('recordInfo').textContent = '';
        document.getElementById('recordInfo').classList.remove('recording');
        
        document.getElementById('playBtn').disabled = false;
        document.getElementById('playbackSlider').disabled = false;
        document.getElementById('addKeyframeBtn').disabled = false;
        document.getElementById('playbackSlider').max = this.recordedFrames.length - 1;
        
        this.updatePlaybackTime();
    }
    
    recordFrame() {
        const frame = {
            timestamp: performance.now(),
            objects: this.objects.map(obj => ({
                position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
                rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
                velocity: { x: obj.userData.velocity.x, y: obj.userData.velocity.y, z: obj.userData.velocity.z },
                pivotRotation: obj.userData.pivot ? obj.userData.pivot.rotation.z : null
            }))
        };
        this.recordedFrames.push(frame);
        document.getElementById('recordingStatus').textContent = `录制中: ${this.recordedFrames.length} 帧`;
    }
    
    saveOriginalState() {
        this.originalSceneState = this.objects.map(obj => ({
            position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
            rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
            velocity: { x: obj.userData.velocity.x, y: obj.userData.velocity.y, z: obj.userData.velocity.z },
            pivotRotation: obj.userData.pivot ? obj.userData.pivot.rotation.z : null
        }));
    }
    
    restoreOriginalState() {
        if (!this.originalSceneState) return;
        
        this.objects.forEach((obj, i) => {
            const state = this.originalSceneState[i];
            if (!state) return;
            
            obj.position.set(state.position.x, state.position.y, state.position.z);
            obj.rotation.set(state.rotation.x, state.rotation.y, state.rotation.z);
            obj.userData.velocity.set(state.velocity.x, state.velocity.y, state.velocity.z);
            
            if (obj.userData.pivot && state.pivotRotation !== null) {
                obj.userData.pivot.rotation.z = state.pivotRotation;
            }
        });
    }
    
    startPlayback() {
        if (this.recordedFrames.length === 0) return;
        
        this.isPlaying = true;
        this.playbackStartTime = performance.now();
        
        document.getElementById('playBtn').disabled = true;
        document.getElementById('pausePlaybackBtn').disabled = false;
        document.getElementById('stopPlaybackBtn').disabled = false;
    }
    
    pausePlayback() {
        this.isPlaying = false;
        
        document.getElementById('playBtn').disabled = false;
        document.getElementById('pausePlaybackBtn').disabled = true;
    }
    
    stopPlayback() {
        this.isPlaying = false;
        this.playbackFrame = 0;
        this.restoreOriginalState();
        
        document.getElementById('playBtn').disabled = false;
        document.getElementById('pausePlaybackBtn').disabled = true;
        document.getElementById('stopPlaybackBtn').disabled = true;
        document.getElementById('playbackSlider').value = 0;
        this.updatePlaybackTime();
    }
    
    updatePlayback() {
        if (!this.isPlaying || this.recordedFrames.length === 0) return;
        
        this.playbackFrame += this.playbackSpeed;
        
        if (this.playbackFrame >= this.recordedFrames.length - 1) {
            this.stopPlayback();
            return;
        }
        
        this.applyFrame(Math.floor(this.playbackFrame));
        document.getElementById('playbackSlider').value = Math.floor(this.playbackFrame);
        this.updatePlaybackTime();
    }
    
    applyFrame(frameIndex) {
        if (frameIndex < 0 || frameIndex >= this.recordedFrames.length) return;
        
        const frame = this.recordedFrames[frameIndex];
        
        this.objects.forEach((obj, i) => {
            const state = frame.objects[i];
            if (!state) return;
            
            obj.position.set(state.position.x, state.position.y, state.position.z);
            obj.rotation.set(state.rotation.x, state.rotation.y, state.rotation.z);
            
            if (obj.userData.pivot && state.pivotRotation !== null) {
                obj.userData.pivot.rotation.z = state.pivotRotation;
            }
        });
    }
    
    jumpToFrame(frameIndex) {
        this.playbackFrame = frameIndex;
        this.applyFrame(frameIndex);
        this.updatePlaybackTime();
    }
    
    updatePlaybackTime() {
        const current = Math.floor(this.playbackFrame / 60);
        const total = Math.floor(this.recordedFrames.length / 60);
        const formatTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toString().padStart(2, '0')}`;
        document.getElementById('playbackTime').textContent = `${formatTime(current)} / ${formatTime(total)}`;
    }
    
    addKeyframe() {
        const comment = prompt('输入关键帧注释:') || '关键帧';
        
        this.keyframes.push({
            frame: Math.floor(this.playbackFrame),
            comment: comment,
            timestamp: Date.now()
        });
        
        this.renderKeyframeList();
    }
    
    deleteKeyframe(index) {
        this.keyframes.splice(index, 1);
        this.renderKeyframeList();
    }
    
    jumpToKeyframe(index) {
        const keyframe = this.keyframes[index];
        this.jumpToFrame(keyframe.frame);
    }
    
    renderKeyframeList() {
        const container = document.getElementById('keyframeList');
        container.innerHTML = '';
        
        if (this.keyframes.length === 0) {
            container.innerHTML = '<div style="padding: 10px; text-align: center; color: #666; font-size: 12px;">暂无关键帧</div>';
            return;
        }
        
        this.keyframes.forEach((kf, i) => {
            const item = document.createElement('div');
            item.className = 'keyframe-item';
            
            const time = Math.floor(kf.frame / 60);
            const timeStr = `${Math.floor(time / 60)}:${(time % 60).toString().padStart(2, '0')}`;
            
            item.innerHTML = `
                <span class="time">${timeStr}</span>
                <span class="comment">${kf.comment}</span>
                <button class="jump" data-index="${i}">跳转</button>
                <button class="delete" data-index="${i}">删除</button>
            `;
            container.appendChild(item);
        });
    }
    
    updateValueDisplays() {
        const inputs = ['sizeX', 'sizeY', 'sizeZ', 'mass', 'velX', 'velY', 'velZ'];
        inputs.forEach(id => {
            const el = document.getElementById(id);
            const display = document.getElementById(id + 'Value');
            if (el && display) display.textContent = el.value;
        });
    }
    
    setupEventListeners() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById(btn.dataset.tab + '-tab').classList.add('active');
                this.removePreview();
            });
        });
        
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
            this.createScene();
        });
        
        document.getElementById('pauseBtn').addEventListener('click', (e) => {
            this.isPaused = !this.isPaused;
            e.target.classList.toggle('active');
        });
        
        document.querySelectorAll('.geo-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.geo-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.selectedGeometry = btn.dataset.geo;
            });
        });
        
        ['sizeX', 'sizeY', 'sizeZ', 'mass', 'velX', 'velY', 'velZ'].forEach(id => {
            document.getElementById(id).addEventListener('input', () => this.updateValueDisplays());
        });
        
        document.getElementById('previewObjectBtn').addEventListener('click', () => this.previewCustomObject());
        document.getElementById('saveTemplateBtn').addEventListener('click', () => this.saveTemplate());
        document.getElementById('spawnCustomBtn').addEventListener('click', () => this.spawnCustomObject());
        
        document.getElementById('templateList').addEventListener('click', (e) => {
            const id = parseInt(e.target.dataset.id);
            if (e.target.classList.contains('spawn')) this.spawnTemplate(id);
            if (e.target.classList.contains('load')) this.loadTemplate(id);
            if (e.target.classList.contains('delete')) this.deleteTemplate(id);
        });
        
        document.getElementById('recordBtn').addEventListener('click', () => this.startRecording());
        document.getElementById('stopRecordBtn').addEventListener('click', () => this.stopRecording());
        document.getElementById('playBtn').addEventListener('click', () => this.startPlayback());
        document.getElementById('pausePlaybackBtn').addEventListener('click', () => this.pausePlayback());
        document.getElementById('stopPlaybackBtn').addEventListener('click', () => this.stopPlayback());
        
        document.querySelectorAll('.speed-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.speed-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.playbackSpeed = parseFloat(btn.dataset.speed);
            });
        });
        
        document.getElementById('playbackSlider').addEventListener('input', (e) => {
            if (!this.recordedFrames.length) return;
            this.jumpToFrame(parseInt(e.target.value));
        });
        
        document.getElementById('addKeyframeBtn').addEventListener('click', () => this.addKeyframe());
        
        document.getElementById('keyframeList').addEventListener('click', (e) => {
            const index = parseInt(e.target.dataset.index);
            if (e.target.classList.contains('jump')) this.jumpToKeyframe(index);
            if (e.target.classList.contains('delete')) this.deleteKeyframe(index);
        });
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
        this.updatePlayback();
        this.controls.update();
        this.updateFPS();
        
        this.renderer.render(this.scene, this.camera);
    }
}

new PhysicsSimulator();
