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
        
        // 自定义物体模板系统
        this.objectTemplates = this.loadTemplates();
        this.customObjects = [];
        this.isCreatingCustom = false;
        this.customObjectParts = [];
        this.tempPreviewMesh = null;
        
        // 录制与回放系统
        this.isRecording = false;
        this.isReplaying = false;
        this.recordedFrames = [];
        this.replayIndex = 0;
        this.replaySpeed = 1;
        this.keyframes = [];
        this.recordingStartTime = 0;
        this.maxRecordingFrames = 3000; // 约50秒@60fps
        
        this.init();
        this.createScene();
        this.setupEventListeners();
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
    
    // ==================== 模板系统 ====================
    
    loadTemplates() {
        const saved = localStorage.getItem('physicsObjectTemplates');
        return saved ? JSON.parse(saved) : this.getDefaultTemplates();
    }
    
    saveTemplates() {
        localStorage.setItem('physicsObjectTemplates', JSON.stringify(this.objectTemplates));
    }
    
    getDefaultTemplates() {
        return {
            'cube': {
                name: '立方体',
                parts: [{ type: 'box', size: [1, 1, 1], position: [0, 0, 0], rotation: [0, 0, 0] }],
                mass: 1,
                material: { color: 0x9c27b0, emissiveIntensity: 0.2 },
                velocity: [0, 0, 0],
                angularVelocity: [0, 0, 0]
            },
            'sphere': {
                name: '球体',
                parts: [{ type: 'sphere', radius: 0.5, position: [0, 0, 0] }],
                mass: 1,
                material: { color: 0x2196f3, emissiveIntensity: 0.2 },
                velocity: [0, 0, 0],
                angularVelocity: [0, 0, 0]
            },
            'cylinder': {
                name: '圆柱体',
                parts: [{ type: 'cylinder', radiusTop: 0.5, radiusBottom: 0.5, height: 1, position: [0, 0, 0] }],
                mass: 1,
                material: { color: 0x4caf50, emissiveIntensity: 0.2 },
                velocity: [0, 0, 0],
                angularVelocity: [0, 0, 0]
            },
            'pyramid': {
                name: '金字塔',
                parts: [{ type: 'cone', radius: 1, height: 1, radialSegments: 4, position: [0, 0, 0] }],
                mass: 1,
                material: { color: 0xff9800, emissiveIntensity: 0.2 },
                velocity: [0, 0, 0],
                angularVelocity: [0, 0, 0]
            },
            'composite_dumbbell': {
                name: '哑铃',
                parts: [
                    { type: 'sphere', radius: 0.4, position: [-1, 0, 0] },
                    { type: 'cylinder', radiusTop: 0.1, radiusBottom: 0.1, height: 1.5, position: [0, 0, 0], rotation: [0, 0, Math.PI/2] },
                    { type: 'sphere', radius: 0.4, position: [1, 0, 0] }
                ],
                mass: 2,
                material: { color: 0xe91e63, emissiveIntensity: 0.2 },
                velocity: [0, 0, 0],
                angularVelocity: [0, 0, 0]
            },
            'composite_rocket': {
                name: '火箭',
                parts: [
                    { type: 'cone', radius: 0.5, height: 1, position: [0, 1.5, 0] },
                    { type: 'cylinder', radiusTop: 0.5, radiusBottom: 0.5, height: 2, position: [0, 0, 0] },
                    { type: 'box', size: [0.8, 0.5, 0.1], position: [0.6, -0.5, 0] },
                    { type: 'box', size: [0.8, 0.5, 0.1], position: [-0.6, -0.5, 0] }
                ],
                mass: 3,
                material: { color: 0xf44336, emissiveIntensity: 0.2 },
                velocity: [0, 0, 0],
                angularVelocity: [0, 0, 0]
            }
        };
    }
    
    createObjectFromTemplate(templateId, position = null) {
        const template = this.objectTemplates[templateId];
        if (!template) return null;
        
        const group = new THREE.Group();
        
        template.parts.forEach(part => {
            let geometry;
            switch(part.type) {
                case 'box':
                    geometry = new THREE.BoxGeometry(...part.size);
                    break;
                case 'sphere':
                    geometry = new THREE.SphereGeometry(part.radius, 16, 16);
                    break;
                case 'cylinder':
                    geometry = new THREE.CylinderGeometry(part.radiusTop, part.radiusBottom, part.height, 16);
                    break;
                case 'cone':
                    geometry = new THREE.ConeGeometry(part.radius, part.height, part.radialSegments || 16);
                    break;
            }
            
            const material = new THREE.MeshPhongMaterial({
                color: template.material.color,
                emissive: template.material.color,
                emissiveIntensity: template.material.emissiveIntensity
            });
            
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(...part.position);
            if (part.rotation) {
                mesh.rotation.set(...part.rotation);
            }
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);
        });
        
        // 计算包围盒来确定半径
        const box = new THREE.Box3().setFromObject(group);
        const size = new THREE.Vector3();
        box.getSize(size);
        const radius = Math.max(size.x, size.y, size.z) / 2;
        
        group.position.copy(position || new THREE.Vector3(
            (Math.random() - 0.5) * 10,
            15,
            (Math.random() - 0.5) * 10
        ));
        
        group.userData = {
            velocity: new THREE.Vector3(...template.velocity),
            angularVelocity: new THREE.Vector3(...template.angularVelocity),
            mass: template.mass,
            radius: radius,
            type: 'custom',
            templateId: templateId,
            isComposite: template.parts.length > 1
        };
        
        this.objects.push(group);
        this.scene.add(group);
        this.updateInfo();
        
        return group;
    }
    
    startCustomObjectCreation() {
        this.isCreatingCustom = true;
        this.customObjectParts = [];
        this.showCustomObjectPanel();
    }
    
    addPartToCustomObject(type, params) {
        const part = { type, ...params };
        this.customObjectParts.push(part);
        this.updateCustomObjectPreview();
    }
    
    updateCustomObjectPreview() {
        if (this.tempPreviewMesh) {
            this.scene.remove(this.tempPreviewMesh);
        }
        
        if (this.customObjectParts.length === 0) return;
        
        const group = new THREE.Group();
        this.customObjectParts.forEach(part => {
            let geometry;
            switch(part.type) {
                case 'box':
                    geometry = new THREE.BoxGeometry(part.size[0], part.size[1], part.size[2]);
                    break;
                case 'sphere':
                    geometry = new THREE.SphereGeometry(part.radius, 16, 16);
                    break;
                case 'cylinder':
                    geometry = new THREE.CylinderGeometry(part.radiusTop, part.radiusBottom, part.height, 16);
                    break;
                case 'cone':
                    geometry = new THREE.ConeGeometry(part.radius, part.height, 16);
                    break;
            }
            
            const material = new THREE.MeshPhongMaterial({
                color: 0x00ff00,
                transparent: true,
                opacity: 0.5,
                wireframe: true
            });
            
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(part.position[0], part.position[1], part.position[2]);
            if (part.rotation) {
                mesh.rotation.set(part.rotation[0], part.rotation[1], part.rotation[2]);
            }
            group.add(mesh);
        });
        
        group.position.set(0, 5, 0);
        this.tempPreviewMesh = group;
        this.scene.add(group);
    }
    
    saveCustomObjectTemplate(name, mass, materialProps, velocity, angularVelocity) {
        const templateId = 'custom_' + Date.now();
        const template = {
            name: name,
            parts: this.customObjectParts.map(p => ({...p})),
            mass: mass,
            material: materialProps,
            velocity: velocity,
            angularVelocity: angularVelocity
        };
        
        this.objectTemplates[templateId] = template;
        this.saveTemplates();
        this.isCreatingCustom = false;
        this.customObjectParts = [];
        
        if (this.tempPreviewMesh) {
            this.scene.remove(this.tempPreviewMesh);
            this.tempPreviewMesh = null;
        }
        
        this.updateTemplateSelector();
        return templateId;
    }
    
    deleteTemplate(templateId) {
        if (this.objectTemplates[templateId] && !templateId.startsWith('custom_')) {
            alert('不能删除默认模板！');
            return;
        }
        delete this.objectTemplates[templateId];
        this.saveTemplates();
        this.updateTemplateSelector();
    }
    
    // ==================== 录制与回放系统 ====================
    
    startRecording() {
        if (this.isReplaying) {
            this.stopReplay();
        }
        this.isRecording = true;
        this.recordedFrames = [];
        this.keyframes = [];
        this.recordingStartTime = performance.now();
        this.updateRecordingUI();
    }
    
    stopRecording() {
        this.isRecording = false;
        this.updateRecordingUI();
    }
    
    addKeyframe(annotation = '') {
        if (!this.isRecording) return;
        
        const frameIndex = this.recordedFrames.length;
        const time = (performance.now() - this.recordingStartTime) / 1000;
        
        this.keyframes.push({
            frameIndex: frameIndex,
            time: time,
            annotation: annotation || `关键帧 ${this.keyframes.length + 1}`
        });
        
        this.showKeyframeMarker(frameIndex, time);
    }
    
    showKeyframeMarker(frameIndex, time) {
        // 在回放时间轴上显示关键帧标记
        const marker = document.createElement('div');
        marker.className = 'keyframe-marker';
        marker.style.left = `${(frameIndex / this.recordedFrames.length) * 100}%`;
        marker.title = `关键帧: ${time.toFixed(2)}s`;
        
        const timeline = document.getElementById('replayTimeline');
        if (timeline) {
            timeline.appendChild(marker);
        }
    }
    
    captureFrame() {
        if (!this.isRecording) return;
        
        if (this.recordedFrames.length >= this.maxRecordingFrames) {
            this.stopRecording();
            alert('录制已达到最大时长限制！');
            return;
        }
        
        const frame = {
            timestamp: performance.now() - this.recordingStartTime,
            objects: this.objects.map(obj => ({
                position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
                rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
                velocity: { x: obj.userData.velocity.x, y: obj.userData.velocity.y, z: obj.userData.velocity.z },
                angularVelocity: { x: obj.userData.angularVelocity.x, y: obj.userData.angularVelocity.y, z: obj.userData.angularVelocity.z },
                templateId: obj.userData.templateId,
                type: obj.userData.type
            })),
            collisionCount: this.collisionCount
        };
        
        this.recordedFrames.push(frame);
        this.updateRecordingProgress();
    }
    
    startReplay() {
        if (this.recordedFrames.length === 0) {
            alert('没有可回放的录制内容！');
            return;
        }
        
        this.isReplaying = true;
        this.replayIndex = 0;
        this.isPaused = false;
        this.updateReplayUI();
    }
    
    stopReplay() {
        this.isReplaying = false;
        this.replayIndex = 0;
        this.updateReplayUI();
    }
    
    pauseReplay() {
        this.isPaused = !this.isPaused;
        this.updateReplayUI();
    }
    
    setReplaySpeed(speed) {
        this.replaySpeed = speed;
    }
    
    seekReplay(frameIndex) {
        this.replayIndex = Math.max(0, Math.min(frameIndex, this.recordedFrames.length - 1));
        this.applyFrame(this.recordedFrames[this.replayIndex]);
    }
    
    applyFrame(frame) {
        // 清除当前物体
        this.clearObjects();

        // 重建物体
        frame.objects.forEach((objData, index) => {
            let obj;
            // 将普通对象转换为 THREE.Vector3
            const position = new THREE.Vector3(objData.position.x, objData.position.y, objData.position.z);
            const rotation = new THREE.Euler(objData.rotation.x, objData.rotation.y, objData.rotation.z);
            const velocity = new THREE.Vector3(objData.velocity.x, objData.velocity.y, objData.velocity.z);
            const angularVelocity = new THREE.Vector3(objData.angularVelocity.x, objData.angularVelocity.y, objData.angularVelocity.z);

            if (objData.templateId && this.objectTemplates[objData.templateId]) {
                obj = this.createObjectFromTemplate(objData.templateId, position);
            } else {
                // 创建基本几何体
                const geometry = new THREE.BoxGeometry(1, 1, 1);
                const material = new THREE.MeshPhongMaterial({ color: 0x9c27b0 });
                obj = new THREE.Mesh(geometry, material);
                obj.position.copy(position);
                obj.userData = {
                    velocity: velocity.clone(),
                    angularVelocity: angularVelocity.clone(),
                    mass: 1,
                    radius: 0.5,
                    type: objData.type || 'box'
                };
                this.objects.push(obj);
                this.scene.add(obj);
            }

            if (obj) {
                obj.position.copy(position);
                obj.rotation.copy(rotation);
                obj.userData.velocity.copy(velocity);
                obj.userData.angularVelocity.copy(angularVelocity);
            }
        });

        this.collisionCount = frame.collisionCount;
        this.updateInfo();
    }
    
    updateReplay() {
        if (!this.isReplaying || this.isPaused) return;
        
        this.replayIndex += this.replaySpeed;
        
        if (this.replayIndex >= this.recordedFrames.length) {
            this.replayIndex = this.recordedFrames.length - 1;
            this.isPaused = true;
        }
        
        const frameIndex = Math.floor(this.replayIndex);
        if (frameIndex < this.recordedFrames.length) {
            this.applyFrame(this.recordedFrames[frameIndex]);
            this.updateReplayProgress(frameIndex);
        }
    }
    
    exportRecording() {
        if (this.recordedFrames.length === 0) {
            alert('没有可导出的录制内容！');
            return;
        }
        
        const recording = {
            version: '1.0',
            timestamp: new Date().toISOString(),
            frames: this.recordedFrames,
            keyframes: this.keyframes,
            templates: this.objectTemplates
        };
        
        const blob = new Blob([JSON.stringify(recording)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `physics_recording_${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
    }
    
    importRecording(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const recording = JSON.parse(e.target.result);
                this.recordedFrames = recording.frames || [];
                this.keyframes = recording.keyframes || [];
                
                // 合并模板
                if (recording.templates) {
                    Object.assign(this.objectTemplates, recording.templates);
                    this.saveTemplates();
                    this.updateTemplateSelector();
                }
                
                alert(`成功导入录制！共 ${this.recordedFrames.length} 帧，${this.keyframes.length} 个关键帧。`);
                this.updateReplayUI();
            } catch (err) {
                alert('导入失败：文件格式错误！');
            }
        };
        reader.readAsText(file);
    }
    
    // ==================== UI更新 ====================
    
    showCustomObjectPanel() {
        const panel = document.getElementById('customObjectPanel');
        if (panel) {
            panel.style.display = 'block';
        }
    }
    
    hideCustomObjectPanel() {
        const panel = document.getElementById('customObjectPanel');
        if (panel) {
            panel.style.display = 'none';
        }
    }
    
    updateTemplateSelector() {
        const selector = document.getElementById('templateSelector');
        if (!selector) return;
        
        selector.innerHTML = '<option value="">选择模板...</option>';
        Object.entries(this.objectTemplates).forEach(([id, template]) => {
            const option = document.createElement('option');
            option.value = id;
            option.textContent = template.name;
            selector.appendChild(option);
        });
    }
    
    updateRecordingUI() {
        const btn = document.getElementById('recordBtn');
        const status = document.getElementById('recordingStatus');
        const keyframeBtn = document.getElementById('keyframeBtn');
        
        if (btn) {
            btn.textContent = this.isRecording ? '停止录制' : '开始录制';
            btn.classList.toggle('recording', this.isRecording);
        }
        
        if (status) {
            status.style.display = this.isRecording ? 'block' : 'none';
        }
        
        if (keyframeBtn) {
            keyframeBtn.disabled = !this.isRecording;
        }
    }
    
    updateRecordingProgress() {
        const progress = document.getElementById('recordingProgress');
        if (progress) {
            const percent = (this.recordedFrames.length / this.maxRecordingFrames) * 100;
            progress.style.width = `${percent}%`;
            progress.textContent = `${this.recordedFrames.length} 帧`;
        }
    }
    
    updateReplayUI() {
        const playBtn = document.getElementById('replayPlayBtn');
        const stopBtn = document.getElementById('replayStopBtn');
        const timeline = document.getElementById('replayTimeline');
        const hasRecording = this.recordedFrames.length > 0;
        
        if (playBtn) {
            playBtn.textContent = this.isPaused ? '继续' : '暂停';
            playBtn.disabled = !this.isReplaying && !hasRecording;
        }
        
        if (stopBtn) {
            stopBtn.disabled = !this.isReplaying;
        }
        
        if (timeline) {
            timeline.style.display = hasRecording ? 'block' : 'none';
        }
    }
    
    updateReplayProgress(frameIndex) {
        const progress = document.getElementById('replayProgress');
        const timeDisplay = document.getElementById('replayTime');
        
        if (progress) {
            const percent = (frameIndex / this.recordedFrames.length) * 100;
            progress.style.width = `${percent}%`;
        }
        
        if (timeDisplay && this.recordedFrames[frameIndex]) {
            const time = (this.recordedFrames[frameIndex].timestamp / 1000).toFixed(2);
            timeDisplay.textContent = `${time}s / ${(this.recordedFrames[this.recordedFrames.length-1].timestamp/1000).toFixed(2)}s`;
        }
    }
    
    // ==================== 原有功能 ====================
    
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
        if (this.isPaused || this.isReplaying) return;
        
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
        
        // 录制帧
        if (this.isRecording) {
            this.captureFrame();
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
            // 对于组合物体，需要遍历删除子对象
            if (obj.isGroup) {
                obj.children.forEach(child => {
                    if (child.geometry) child.geometry.dispose();
                    if (child.material) child.material.dispose();
                });
            } else {
                if (obj.geometry) obj.geometry.dispose();
                if (obj.material) obj.material.dispose();
            }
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
            this.createScene();
        });
        
        document.getElementById('pauseBtn').addEventListener('click', (e) => {
            this.isPaused = !this.isPaused;
            e.target.classList.toggle('active');
        });
        
        document.getElementById('addObjectBtn').addEventListener('click', () => {
            this.addObject();
        });
        
        // 自定义物体相关事件
        document.getElementById('createCustomBtn')?.addEventListener('click', () => {
            this.startCustomObjectCreation();
        });
        
        document.getElementById('templateSelector')?.addEventListener('change', (e) => {
            if (e.target.value) {
                this.createObjectFromTemplate(e.target.value);
                e.target.value = '';
            }
        });
        
        // 录制相关事件
        document.getElementById('recordBtn')?.addEventListener('click', () => {
            if (this.isRecording) {
                this.stopRecording();
            } else {
                this.startRecording();
            }
        });
        
        document.getElementById('keyframeBtn')?.addEventListener('click', () => {
            const annotation = prompt('输入关键帧注释（可选）：');
            this.addKeyframe(annotation);
        });
        
        document.getElementById('replayBtn')?.addEventListener('click', () => {
            this.startReplay();
        });
        
        document.getElementById('replayPlayBtn')?.addEventListener('click', () => {
            this.pauseReplay();
        });
        
        document.getElementById('replayStopBtn')?.addEventListener('click', () => {
            this.stopReplay();
        });
        
        document.getElementById('replaySpeed')?.addEventListener('change', (e) => {
            this.setReplaySpeed(parseFloat(e.target.value));
        });
        
        document.getElementById('exportRecordingBtn')?.addEventListener('click', () => {
            this.exportRecording();
        });
        
        document.getElementById('importRecordingBtn')?.addEventListener('click', () => {
            document.getElementById('importFile').click();
        });
        
        document.getElementById('importFile')?.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.importRecording(e.target.files[0]);
                e.target.value = '';
            }
        });
        
        // 自定义物体面板事件
        this.setupCustomObjectPanelEvents();
    }
    
    setupCustomObjectPanelEvents() {
        document.getElementById('addPartBtn')?.addEventListener('click', () => {
            const type = document.getElementById('partType').value;
            const x = parseFloat(document.getElementById('partPosX').value) || 0;
            const y = parseFloat(document.getElementById('partPosY').value) || 0;
            const z = parseFloat(document.getElementById('partPosZ').value) || 0;
            
            let params = { position: [x, y, z] };
            
            switch(type) {
                case 'box':
                    params.size = [
                        parseFloat(document.getElementById('boxSizeX').value) || 1,
                        parseFloat(document.getElementById('boxSizeY').value) || 1,
                        parseFloat(document.getElementById('boxSizeZ').value) || 1
                    ];
                    break;
                case 'sphere':
                    params.radius = parseFloat(document.getElementById('sphereRadius').value) || 0.5;
                    break;
                case 'cylinder':
                    params.radiusTop = parseFloat(document.getElementById('cylRadiusTop').value) || 0.5;
                    params.radiusBottom = parseFloat(document.getElementById('cylRadiusBottom').value) || 0.5;
                    params.height = parseFloat(document.getElementById('cylHeight').value) || 1;
                    break;
                case 'cone':
                    params.radius = parseFloat(document.getElementById('coneRadius').value) || 0.5;
                    params.height = parseFloat(document.getElementById('coneHeight').value) || 1;
                    break;
            }
            
            this.addPartToCustomObject(type, params);
            this.updatePartList();
        });
        
        document.getElementById('saveTemplateBtn')?.addEventListener('click', () => {
            const name = document.getElementById('templateName').value;
            if (!name) {
                alert('请输入模板名称！');
                return;
            }
            if (this.customObjectParts.length === 0) {
                alert('请至少添加一个几何体！');
                return;
            }
            
            const mass = parseFloat(document.getElementById('templateMass').value) || 1;
            const color = parseInt(document.getElementById('templateColor').value.replace('#', '0x')) || 0x9c27b0;
            const vx = parseFloat(document.getElementById('initVelX').value) || 0;
            const vy = parseFloat(document.getElementById('initVelY').value) || 0;
            const vz = parseFloat(document.getElementById('initVelZ').value) || 0;
            const avx = parseFloat(document.getElementById('initAngVelX').value) || 0;
            const avy = parseFloat(document.getElementById('initAngVelY').value) || 0;
            const avz = parseFloat(document.getElementById('initAngVelZ').value) || 0;
            
            this.saveCustomObjectTemplate(
                name,
                mass,
                { color: color, emissiveIntensity: 0.2 },
                [vx, vy, vz],
                [avx, avy, avz]
            );
            
            this.hideCustomObjectPanel();
            alert('模板保存成功！');
        });
        
        document.getElementById('cancelCustomBtn')?.addEventListener('click', () => {
            this.isCreatingCustom = false;
            this.customObjectParts = [];
            if (this.tempPreviewMesh) {
                this.scene.remove(this.tempPreviewMesh);
                this.tempPreviewMesh = null;
            }
            this.hideCustomObjectPanel();
        });
        
        document.getElementById('partType')?.addEventListener('change', (e) => {
            document.querySelectorAll('.part-params').forEach(el => el.style.display = 'none');
            document.getElementById(e.target.value + 'Params').style.display = 'block';
        });
    }
    
    updatePartList() {
        const list = document.getElementById('partList');
        if (!list) return;
        
        list.innerHTML = '';
        this.customObjectParts.forEach((part, index) => {
            const item = document.createElement('div');
            item.className = 'part-item';
            item.innerHTML = `
                <span>${index + 1}. ${part.type} - [${part.position.map(p => p.toFixed(1)).join(', ')}]</span>
                <button onclick="simulator.removePart(${index})">删除</button>
            `;
            list.appendChild(item);
        });
    }
    
    removePart(index) {
        this.customObjectParts.splice(index, 1);
        this.updateCustomObjectPreview();
        this.updatePartList();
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
        
        if (this.isReplaying) {
            this.updateReplay();
        } else {
            this.updatePhysics(deltaTime);
        }
        
        this.controls.update();
        this.updateFPS();
        
        this.renderer.render(this.scene, this.camera);
    }
}

// 创建全局实例供HTML调用
window.simulator = new PhysicsSimulator();

// 初始化模板选择器
setTimeout(() => {
    window.simulator.updateTemplateSelector();
}, 100);
