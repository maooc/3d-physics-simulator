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
        if (this.isPaused) return;
        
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
