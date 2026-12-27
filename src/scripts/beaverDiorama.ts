import * as THREE from 'three';

type PipeType = 'straight' | 'elbow' | 'tee';

interface TileData {
	row: number;
	col: number;
	type: PipeType;
	rot: number;
	targetAngle: number;
	currentAngle: number;
	solRot: number;
	onPath: boolean;
	req: number[];
	jammed: boolean;
	group: THREE.Group;
	pipePivot: THREE.Group;
	socketMesh: THREE.Mesh;
	hitMesh: THREE.Mesh;
	pipeMats: THREE.MeshStandardMaterial[];
	flangeMats: THREE.MeshStandardMaterial[];
	logMesh: THREE.Group | null;
	hoverLift: number;
	wet: boolean;
}

interface Marble {
	mesh: THREE.Mesh;
	r: number;
	c: number;
	enterDir: number;
	exitDir: number | null;
	progress: number;
	speed: number;
	warn: boolean;
}

interface Particle {
	mesh: THREE.Mesh;
	vx: number;
	vy: number;
	vz: number;
	rx: number;
	ry: number;
	life: number;
	maxLife: number;
}

const COLS = 5;
const ROWS = 3;
const TILE = 1.18;
const PIPE_R = 0.175;
const PIPE_Y = 0.28;
// 0: N (-Z), 1: E (+X), 2: S (+Z), 3: W (-X)
const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];
const BASE: Record<PipeType, number[]> = {
	straight: [1, 3],
	elbow: [0, 1],
	tee: [0, 1, 3],
};

const WIN_QUIPS = [
	'DAG turned green. Taking a dam nap.',
	'Zero NULLs spilled. Promote the beaver.',
	'Schema migrated. Nobody cried.',
	'LGTM. Shipped on a Friday.',
	'Latency: 1 dam millisecond.',
	'Flow healthy. Back to chewing logs.',
];

const LEAK_QUIPS = [
	'A stray NULL splashed off the deck.',
	'Paging on-call beaver (#incidents).',
	'Upstream renamed a column again.',
	'Mild spill on the south bank.',
];

const BOOP_QUIPS = [
	'“A dam is just a stateful stream processor.”',
	'“Real engineers test in prod. Gently.”',
	'“Have you tried restarting the DAG?”',
	'“SELECT * FROM snacks LIMIT 999;”',
	'“If it ain’t broke, add a Kafka topic.”',
];

const PALETTES = {
	light: {
		bgHemiSky: 0xfffdf8,
		bgHemiGround: 0xd8d2c6,
		keyColor: 0xfff4df,
		keyIntensity: 2.0,
		rimColor: 0xdbeafe,
		rimIntensity: 0.65,
		ambientIntensity: 0.55,
		slab: 0xe9e6df,
		slabSide: 0xd4cfc5,
		socket: 0xdfdbd2,
		socketHover: 0xd3cec2,
		water: 0x89b8b4,
		pipeIdle: 0xc2bdb2,
		pipeWet: 0x2f9468,
		flangeIdle: 0x8f8779,
		flangeWet: 0x1f6e4c,
		beaverFur: 0x8c5730,
		beaverBelly: 0xc79a70,
		hat: 0xe09f24,
		tree: 0x6f846b,
		trunk: 0x6f4a2e,
		marbleGood: 0x2f9468,
		marbleWarn: 0xd97706,
		marbleLeak: 0xcf3838,
		hopperIdle: 0xc9c3b8,
		hopperWin: 0x2f9468,
		woodLog: 0x7b4e2b,
		woodEnd: 0xcba178,
		deskLamp: 0,
	},
	dark: {
		bgHemiSky: 0x9aa9bd,
		bgHemiGround: 0x1b1a18,
		keyColor: 0xcfdbf0,
		keyIntensity: 1.35,
		rimColor: 0xf59e0b,
		rimIntensity: 0.9,
		ambientIntensity: 0.45,
		slab: 0x2b2a28,
		slabSide: 0x201f1d,
		socket: 0x232220,
		socketHover: 0x34322e,
		water: 0x2e5e60,
		pipeIdle: 0x4f4d48,
		pipeWet: 0x3dd68c,
		flangeIdle: 0x706c64,
		flangeWet: 0x25a167,
		beaverFur: 0x8c5730,
		beaverBelly: 0xc1936a,
		hat: 0xf2b035,
		tree: 0x49614b,
		trunk: 0x5c3c24,
		marbleGood: 0x3dd68c,
		marbleWarn: 0xfbbf24,
		marbleLeak: 0xf87171,
		hopperIdle: 0x4a4843,
		hopperWin: 0x3dd68c,
		woodLog: 0x6d4425,
		woodEnd: 0xb98c63,
		deskLamp: 1.8,
	},
};

export function initBeaverDiorama(root: HTMLElement) {
	const canvasWrap = root.querySelector<HTMLElement>('[data-canvas-wrap]');
	const statusEl = root.querySelector<HTMLElement>('[data-status]');
	const hintBtn = root.querySelector<HTMLButtonElement>('[data-hint]');
	const newBtn = root.querySelector<HTMLButtonElement>('[data-new]');
	const soundBtn = root.querySelector<HTMLButtonElement>('[data-sound]');
	const nextBtn = root.querySelector<HTMLButtonElement>('[data-next]');
	if (!canvasWrap || !statusEl) return;

	// WebGL check
	let renderer: THREE.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
	} catch {
		canvasWrap.innerHTML =
			'<p style="font-family:var(--font-mono);font-size:0.85rem;color:var(--gray-11);text-align:center;padding:3rem 1rem;">WebGL unavailable — the beaver is taking a coffee break.</p>';
		return;
	}

	const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.04;
	renderer.domElement.style.display = 'block';
	renderer.domElement.style.width = '100%';
	renderer.domElement.style.height = '100%';
	renderer.domElement.style.touchAction = 'manipulation';
	canvasWrap.appendChild(renderer.domElement);

	// Scene & camera (tactile miniature diorama angle)
	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(31, 16 / 9, 0.1, 60);
	const baseCamPos = new THREE.Vector3(0, 7.6, 8.9);
	const lookTarget = new THREE.Vector3(0, 0.05, 0.15);
	camera.position.copy(baseCamPos);
	camera.lookAt(lookTarget);

	// Lighting
	const hemi = new THREE.HemisphereLight(0xfffdf8, 0xd8d2c6, 1.0);
	scene.add(hemi);

	const ambient = new THREE.AmbientLight(0xffffff, 0.5);
	scene.add(ambient);

	const keyLight = new THREE.DirectionalLight(0xfff4df, 2.0);
	keyLight.position.set(5.5, 11, 6.2);
	keyLight.castShadow = true;
	keyLight.shadow.mapSize.set(1024, 1024);
	keyLight.shadow.camera.near = 2;
	keyLight.shadow.camera.far = 26;
	const s = 6.2;
	keyLight.shadow.camera.left = -s;
	keyLight.shadow.camera.right = s;
	keyLight.shadow.camera.top = s;
	keyLight.shadow.camera.bottom = -s;
	keyLight.shadow.bias = -0.0005;
	keyLight.shadow.normalBias = 0.025;
	scene.add(keyLight);

	const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.6);
	rimLight.position.set(-7, 5, -5);
	scene.add(rimLight);

	// Cozy warm lamp near the beaver (turns on at night!)
	const beaverLamp = new THREE.PointLight(0xffb454, 0, 6.5, 1.5);
	beaverLamp.position.set(-3.9, 2.1, 0.5);
	scene.add(beaverLamp);

	// Web Audio subtle foley
	let audioCtx: AudioContext | null = null;
	let muted = false;
	try {
		muted = localStorage.getItem('bpg-muted') === '1';
	} catch {}
	const syncSoundLabel = () => {
		if (soundBtn) soundBtn.textContent = muted ? 'Muted' : 'Sound';
	};
	syncSoundLabel();

	function playTone(freq: number, dur: number, vol = 0.06, endFreq?: number, delay = 0) {
		if (muted) return;
		if (!audioCtx) {
			const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
			if (!AC) return;
			audioCtx = new AC();
		}
		if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
		const t = audioCtx.currentTime + delay;
		const osc = audioCtx.createOscillator();
		const g = audioCtx.createGain();
		osc.type = 'triangle';
		osc.frequency.setValueAtTime(freq, t);
		if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(50, endFreq), t + dur);
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		osc.connect(g);
		g.connect(audioCtx.destination);
		osc.start(t);
		osc.stop(t + dur + 0.02);
	}

	const sfx = {
		clack: () => playTone(290, 0.055, 0.065, 140),
		bonk: () => {
			playTone(175, 0.11, 0.1, 80);
			playTone(360, 0.05, 0.04, 190, 0.02);
		},
		spill: () => playTone(240, 0.12, 0.035, 90),
		deliver: () => playTone(620, 0.08, 0.035, 780),
		boop: () => playTone(480, 0.09, 0.055, 760),
		win: () => {
			[392, 493.88, 587.33, 783.99].forEach((f, i) => playTone(f, 0.24, 0.06, undefined, i * 0.065));
			playTone(120, 0.12, 0.09, 55, 0.2);
		},
	};

	// Root diorama group (allows subtle pointer tilt)
	const world = new THREE.Group();
	scene.add(world);

	// Shared theme-reactive materials
	const getTheme = (): 'light' | 'dark' =>
		document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

	let pal = PALETTES[getTheme()];

	const slabTopMat = new THREE.MeshStandardMaterial({ color: pal.slab, roughness: 0.88, metalness: 0.02 });
	const slabSideMat = new THREE.MeshStandardMaterial({ color: pal.slabSide, roughness: 0.92, metalness: 0.02 });
	const waterMat = new THREE.MeshStandardMaterial({
		color: pal.water,
		roughness: 0.22,
		metalness: 0.08,
		transparent: true,
		opacity: 0.78,
	});
	const beaverFurMat = new THREE.MeshStandardMaterial({ color: pal.beaverFur, roughness: 0.82 });
	const beaverBellyMat = new THREE.MeshStandardMaterial({ color: pal.beaverBelly, roughness: 0.85 });
	const hatMat = new THREE.MeshStandardMaterial({ color: pal.hat, roughness: 0.36, metalness: 0.1 });
	const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e1a16, roughness: 0.25 });
	const toothMat = new THREE.MeshStandardMaterial({ color: 0xfbf8f1, roughness: 0.35 });
	const metalMat = new THREE.MeshStandardMaterial({ color: 0x9e9b95, roughness: 0.35, metalness: 0.65 });
	const treeMat = new THREE.MeshStandardMaterial({ color: pal.tree, roughness: 0.88 });
	const trunkMat = new THREE.MeshStandardMaterial({ color: pal.trunk, roughness: 0.9 });
	const hopperMat = new THREE.MeshStandardMaterial({ color: pal.hopperIdle, roughness: 0.45, metalness: 0.2 });
	const woodLogMat = new THREE.MeshStandardMaterial({ color: pal.woodLog, roughness: 0.88 });
	const woodEndMat = new THREE.MeshStandardMaterial({ color: pal.woodEnd, roughness: 0.85 });

	// Build floating cutaway slab
	const boardW = COLS * TILE + 2.55;
	const boardD = ROWS * TILE + 1.05;
	const slabBase = new THREE.Mesh(
		new THREE.BoxGeometry(boardW, 0.56, boardD),
		[slabSideMat, slabSideMat, slabTopMat, slabSideMat, slabSideMat, slabSideMat],
	);
	slabBase.position.y = -0.28;
	slabBase.receiveShadow = true;
	slabBase.castShadow = true;
	world.add(slabBase);

	// River cutaway channel along the left (dam side)
	const riverGeo = new THREE.PlaneGeometry(1.1, boardD - 0.16, 6, 16);
	riverGeo.rotateX(-Math.PI / 2);
	const riverMesh = new THREE.Mesh(riverGeo, waterMat);
	riverMesh.position.set(-boardW / 2 + 0.68, 0.015, 0);
	riverMesh.receiveShadow = true;
	world.add(riverMesh);

	// Subtle stylized pine trees on the back edge for miniature diorama depth
	function makeTree(x: number, z: number, scale: number) {
		const g = new THREE.Group();
		const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.36, 8), trunkMat);
		trunk.position.y = 0.18;
		trunk.castShadow = true;
		g.add(trunk);
		const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.58, 7), treeMat);
		c1.position.y = 0.52;
		c1.castShadow = true;
		g.add(c1);
		const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.44, 7), treeMat);
		c2.position.y = 0.82;
		c2.castShadow = true;
		g.add(c2);
		g.position.set(x, 0, z);
		g.scale.setScalar(scale);
		return g;
	}
	world.add(makeTree(-boardW / 2 + 0.34, -boardD / 2 + 0.4, 0.95));
	world.add(makeTree(boardW / 2 - 0.42, -boardD / 2 + 0.38, 0.78));

	// Tiny timber pile near the dam
	const pile = new THREE.Group();
	const logGeoMini = new THREE.CylinderGeometry(0.06, 0.06, 0.48, 8);
	logGeoMini.rotateX(Math.PI / 2);
	[
		[0, 0.06, 0],
		[0.13, 0.06, 0],
		[0.065, 0.16, 0],
	].forEach(([lx, ly, lz]) => {
		const l = new THREE.Mesh(logGeoMini, [woodLogMat, woodEndMat, woodEndMat]);
		l.position.set(lx, ly, lz);
		l.castShadow = true;
		pile.add(l);
	});
	pile.position.set(-boardW / 2 + 0.28, 0, boardD / 2 - 0.44);
	pile.rotation.y = 0.25;
	world.add(pile);

	// Build sculpted 3D Hard-Hat Beaver!
	const beaverGroup = new THREE.Group();
	const beaverInner = new THREE.Group();
	beaverGroup.add(beaverInner);

	// Body
	const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), beaverFurMat);
	body.scale.set(0.95, 1.08, 0.9);
	body.position.set(0, 0.36, 0);
	body.castShadow = true;
	beaverInner.add(body);

	const belly = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), beaverBellyMat);
	belly.scale.set(0.85, 0.95, 0.6);
	belly.position.set(0.14, 0.34, 0);
	beaverInner.add(belly);

	// Paddle tail
	const tailPivot = new THREE.Group();
	tailPivot.position.set(-0.22, 0.18, 0);
	const tail = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshStandardMaterial({ color: 0x5c3a22, roughness: 0.92 }));
	tail.scale.set(1.45, 0.22, 0.72);
	tail.position.set(-0.18, -0.02, 0);
	tail.castShadow = true;
	tailPivot.add(tail);
	beaverInner.add(tailPivot);

	// Head group
	const headGroup = new THREE.Group();
	headGroup.position.set(0.02, 0.72, 0);
	const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), beaverFurMat);
	head.scale.set(1.04, 0.94, 1.0);
	head.castShadow = true;
	headGroup.add(head);

	// Ears
	[-0.17, 0.17].forEach((ez) => {
		const ear = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), beaverFurMat);
		ear.position.set(-0.04, 0.18, ez);
		ear.castShadow = true;
		headGroup.add(ear);
	});

	// Snout
	const snout = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), beaverBellyMat);
	snout.scale.set(0.8, 0.7, 1.1);
	snout.position.set(0.2, -0.04, 0);
	headGroup.add(snout);

	// Nose
	const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), eyeMat);
	nose.position.set(0.28, -0.01, 0);
	headGroup.add(nose);

	// Buck teeth
	[-0.032, 0.032].forEach((tz) => {
		const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.075, 0.048), toothMat);
		tooth.position.set(0.24, -0.115, tz);
		headGroup.add(tooth);
	});

	// Eyes
	[-0.095, 0.095].forEach((ez) => {
		const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), eyeMat);
		eye.position.set(0.2, 0.065, ez);
		headGroup.add(eye);
	});

	// Hard hat!
	const hatDome = new THREE.Mesh(
		new THREE.SphereGeometry(0.235, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
		hatMat,
	);
	hatDome.position.set(0, 0.08, 0);
	hatDome.castShadow = true;
	headGroup.add(hatDome);
	const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.036, 22), hatMat);
	hatBrim.position.set(0.015, 0.085, 0);
	hatBrim.castShadow = true;
	headGroup.add(hatBrim);

	beaverInner.add(headGroup);

	// Little wrench in front paw
	const armPivot = new THREE.Group();
	armPivot.position.set(0.18, 0.44, 0.22);
	const paw = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), beaverFurMat);
	armPivot.add(paw);
	const wHandle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.035), metalMat);
	wHandle.position.set(0.05, 0.14, 0.03);
	wHandle.rotation.z = -0.35;
	wHandle.castShadow = true;
	armPivot.add(wHandle);
	const wHead = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.022, 8, 12, Math.PI * 1.4), metalMat);
	wHead.position.set(0.11, 0.3, 0.03);
	wHead.rotation.z = 0.9;
	armPivot.add(wHead);
	beaverInner.add(armPivot);

	// Invisible raycast hitbox for booping the beaver
	const beaverHit = new THREE.Mesh(
		new THREE.BoxGeometry(0.9, 1.25, 0.9),
		new THREE.MeshBasicMaterial({ visible: false }),
	);
	beaverHit.position.set(0, 0.6, 0);
	beaverHit.userData = { kind: 'beaver' };
	beaverGroup.add(beaverHit);

	world.add(beaverGroup);

	// Intake sluice (RAW) + Output hopper (PROD)
	const rawIntake = new THREE.Group();
	const rawPipe = new THREE.Mesh(new THREE.CylinderGeometry(PIPE_R + 0.02, PIPE_R + 0.02, 0.68, 18), metalMat);
	rawPipe.rotation.z = Math.PI / 2;
	rawPipe.position.set(-0.34, PIPE_Y, 0);
	rawPipe.castShadow = true;
	rawIntake.add(rawPipe);
	const rawCollar = new THREE.Mesh(new THREE.CylinderGeometry(PIPE_R + 0.075, PIPE_R + 0.075, 0.09, 18), hatMat);
	rawCollar.rotation.z = Math.PI / 2;
	rawCollar.position.set(-0.04, PIPE_Y, 0);
	rawCollar.castShadow = true;
	rawIntake.add(rawCollar);
	world.add(rawIntake);

	const prodHopper = new THREE.Group();
	const prodPipe = new THREE.Mesh(new THREE.CylinderGeometry(PIPE_R + 0.02, PIPE_R + 0.02, 0.56, 18), hopperMat);
	prodPipe.rotation.z = Math.PI / 2;
	prodPipe.position.set(0.28, PIPE_Y, 0);
	prodPipe.castShadow = true;
	prodHopper.add(prodPipe);
	const hopperFunnel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.36, 20), hopperMat);
	hopperFunnel.position.set(0.56, PIPE_Y + 0.06, 0);
	hopperFunnel.castShadow = true;
	prodHopper.add(hopperFunnel);
	const hopperRim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.035, 10, 22), metalMat);
	hopperRim.rotation.x = Math.PI / 2;
	hopperRim.position.set(0.56, PIPE_Y + 0.24, 0);
	prodHopper.add(hopperRim);
	world.add(prodHopper);

	// Pipe container
	const tilesGroup = new THREE.Group();
	world.add(tilesGroup);

	// Marbles & particles containers
	const fxGroup = new THREE.Group();
	world.add(fxGroup);

	// Game state
	let level = 1;
	let fixedCount = 0;
	let startRow = 1;
	let endRow = 1;
	let tiles: TileData[] = [];
	let marbles: Marble[] = [];
	let particles: Particle[] = [];
	let solved = false;
	let started = false;
	let spawnTimer = 0.6;
	let animTime = 0;
	let beaverHop = 0;
	let beaverShake = 0;
	let boopCooldown = 0;
	let lastQuip = -1;
	let hoveredIdx = -1;
	let statusOverride: string | null = null;
	let statusTimer = 0;

	const pick = (arr: string[]) => {
		let i = Math.floor(Math.random() * arr.length);
		if (i === lastQuip && arr.length > 1) i = (i + 1) % arr.length;
		lastQuip = i;
		return arr[i];
	};

	const gridX = (col: number) => (col - (COLS - 1) / 2) * TILE;
	const gridZ = (row: number) => (row - (ROWS - 1) / 2) * TILE;
	const idx = (r: number, c: number) => r * COLS + c;

	const portsOf = (t: TileData) => (t.jammed ? [] : BASE[t.type].map((d) => (d + t.rot) % 4));
	const matchesPorts = (type: PipeType, rot: number, need: number[]) => {
		const p = BASE[type].map((d) => (d + rot) % 4);
		return need.every((d) => p.includes(d));
	};

	function setStatus(text?: string, holdSec = 0) {
		if (text) {
			statusOverride = text;
			statusTimer = holdSec;
			statusEl!.textContent = text;
			return;
		}
		statusOverride = null;
		statusTimer = 0;
		const lv = String(level).padStart(2, '0');
		statusEl!.textContent = `lvl ${lv} · ${fixedCount} fixed`;
	}

	function buildPipeMesh(type: PipeType, pipeMat: THREE.MeshStandardMaterial, flangeMat: THREE.MeshStandardMaterial) {
		const pivot = new THREE.Group();
		const half = TILE / 2;
		const flangeGeo = new THREE.CylinderGeometry(PIPE_R + 0.055, PIPE_R + 0.055, 0.085, 18);

		const addArm = (dir: number) => {
			const arm = new THREE.Mesh(new THREE.CylinderGeometry(PIPE_R, PIPE_R, half, 18), pipeMat);
			const fl = new THREE.Mesh(flangeGeo, flangeMat);
			arm.castShadow = true;
			arm.receiveShadow = true;
			fl.castShadow = true;
			if (dir === 0) {
				// N (-Z)
				arm.rotation.x = Math.PI / 2;
				arm.position.set(0, PIPE_Y, -half / 2);
				fl.rotation.x = Math.PI / 2;
				fl.position.set(0, PIPE_Y, -half + 0.045);
			} else if (dir === 1) {
				// E (+X)
				arm.rotation.z = Math.PI / 2;
				arm.position.set(half / 2, PIPE_Y, 0);
				fl.rotation.z = Math.PI / 2;
				fl.position.set(half - 0.045, PIPE_Y, 0);
			} else if (dir === 2) {
				// S (+Z)
				arm.rotation.x = Math.PI / 2;
				arm.position.set(0, PIPE_Y, half / 2);
				fl.rotation.x = Math.PI / 2;
				fl.position.set(0, PIPE_Y, half - 0.045);
			} else {
				// W (-X)
				arm.rotation.z = Math.PI / 2;
				arm.position.set(-half / 2, PIPE_Y, 0);
				fl.rotation.z = Math.PI / 2;
				fl.position.set(-half + 0.045, PIPE_Y, 0);
			}
			pivot.add(arm, fl);
		};

		BASE[type].forEach(addArm);

		// Sculpted rounded corner/hub joint
		const hub = new THREE.Mesh(new THREE.SphereGeometry(PIPE_R + 0.012, 18, 14), pipeMat);
		hub.position.set(0, PIPE_Y, 0);
		hub.castShadow = true;
		hub.receiveShadow = true;
		pivot.add(hub);

		return pivot;
	}

	function buildLogObstacle(): THREE.Group {
		const g = new THREE.Group();
		const l = new THREE.Mesh(
			new THREE.CylinderGeometry(0.11, 0.12, 0.86, 12),
			[woodLogMat, woodEndMat, woodEndMat],
		);
		l.rotation.z = Math.PI / 2;
		l.rotation.y = 0.45;
		l.position.y = PIPE_Y + 0.2;
		l.castShadow = true;
		g.add(l);
		return g;
	}

	function clearFX() {
		marbles.forEach((m) => fxGroup.remove(m.mesh));
		particles.forEach((p) => fxGroup.remove(p.mesh));
		marbles = [];
		particles = [];
	}

	function buildLevel() {
		while (tilesGroup.children.length) tilesGroup.remove(tilesGroup.children[0]);
		clearFX();
		tiles = [];
		solved = false;
		started = false;
		hoveredIdx = -1;
		spawnTimer = 0.55;
		if (nextBtn) nextBtn.hidden = true;
		hopperMat.color.setHex(pal.hopperIdle);
		hopperMat.emissive.setHex(0x000000);

		startRow = Math.floor(Math.random() * ROWS);
		endRow = Math.floor(Math.random() * ROWS);

		// Position beaver, RAW sluice, and PROD hopper on their active rows
		rawIntake.position.set(gridX(0) - TILE / 2, 0, gridZ(startRow));
		prodHopper.position.set(gridX(COLS - 1) + TILE / 2, 0, gridZ(endRow));
		beaverGroup.position.set(-boardW / 2 + 0.72, 0, gridZ(startRow) + (startRow === 2 ? -0.58 : 0.62));
		beaverGroup.rotation.y = startRow === 2 ? 0.55 : -0.4;

		// Guaranteed simple column-by-column walk
		const path: [number, number][] = [];
		let r = startRow;
		for (let c = 0; c < COLS; c++) {
			path.push([r, c]);
			const targetR = c === COLS - 1 ? endRow : Math.floor(Math.random() * ROWS);
			while (r !== targetR) {
				r += r < targetR ? 1 : -1;
				path.push([r, c]);
			}
		}

		const pathSet = new Set(path.map(([pr, pc]) => `${pr},${pc}`));
		const reqDirs = new Map<string, number[]>();
		for (let i = 0; i < path.length; i++) {
			const [pr, pc] = path[i];
			const ds: number[] = [];
			if (i === 0) ds.push(3);
			else {
				const [a, b] = path[i - 1];
				for (let d = 0; d < 4; d++) if (a === pr + DR[d] && b === pc + DC[d]) ds.push(d);
			}
			if (i === path.length - 1) ds.push(1);
			else {
				const [a, b] = path[i + 1];
				for (let d = 0; d < 4; d++) if (a === pr + DR[d] && b === pc + DC[d]) ds.push(d);
			}
			reqDirs.set(`${pr},${pc}`, ds);
		}

		// Pick 1 jammed wooden log on level 2+
		const mid = path.slice(1, path.length - 1);
		const jamKey =
			level >= 2 && mid.length > 0
				? `${mid[Math.floor(Math.random() * mid.length)][0]},${mid[Math.floor(Math.random() * mid.length)][1]}`
				: null;

		const socketGeo = new THREE.BoxGeometry(TILE - 0.08, 0.06, TILE - 0.08);
		const hitGeo = new THREE.BoxGeometry(TILE - 0.04, 0.72, TILE - 0.04);

		for (let row = 0; row < ROWS; row++) {
			for (let col = 0; col < COLS; col++) {
				const key = `${row},${col}`;
				let type: PipeType;
				let rot: number;
				let solRot: number;
				let onPath = false;
				let req: number[] = [];
				let jammed = false;

				if (pathSet.has(key)) {
					onPath = true;
					req = reqDirs.get(key)!;
					type = (req[0] + 2) % 4 === req[1] ? 'straight' : 'elbow';
					solRot = 0;
					for (let k = 0; k < 4; k++) {
						if (matchesPorts(type, k, req)) {
							solRot = k;
							break;
						}
					}
					const shifts = type === 'straight' ? [1, 3] : [1, 2, 3];
					rot =
						Math.random() < (level === 1 ? 0.65 : 0.85)
							? (solRot + shifts[Math.floor(Math.random() * shifts.length)]) % 4
							: solRot;
					jammed = key === jamKey;
				} else {
					const decoys: PipeType[] = ['straight', 'elbow', 'tee'];
					type = decoys[Math.floor(Math.random() * decoys.length)];
					rot = Math.floor(Math.random() * 4);
					solRot = rot;
				}

				const pipeMat = new THREE.MeshStandardMaterial({
					color: pal.pipeIdle,
					roughness: 0.42,
					metalness: 0.08,
				});
				const flangeMat = new THREE.MeshStandardMaterial({
					color: pal.flangeIdle,
					roughness: 0.45,
					metalness: 0.42,
				});

				const group = new THREE.Group();
				group.position.set(gridX(col), 0, gridZ(row));

				const socketMesh = new THREE.Mesh(
					socketGeo,
					new THREE.MeshStandardMaterial({ color: pal.socket, roughness: 0.9 }),
				);
				socketMesh.position.y = 0.015;
				socketMesh.receiveShadow = true;
				group.add(socketMesh);

				const pipePivot = buildPipeMesh(type, pipeMat, flangeMat);
				const initAngle = -rot * (Math.PI / 2);
				pipePivot.rotation.y = initAngle;
				group.add(pipePivot);

				let logMesh: THREE.Group | null = null;
				if (jammed) {
					logMesh = buildLogObstacle();
					group.add(logMesh);
				}

				const hitMesh = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
				hitMesh.position.y = 0.25;
				hitMesh.userData = { kind: 'tile', index: tiles.length };
				group.add(hitMesh);

				tilesGroup.add(group);
				tiles.push({
					row,
					col,
					type,
					rot,
					targetAngle: initAngle,
					currentAngle: initAngle,
					solRot,
					onPath,
					req,
					jammed,
					group,
					pipePivot,
					socketMesh,
					hitMesh,
					pipeMats: [pipeMat],
					flangeMats: [flangeMat],
					logMesh,
					hoverLift: 0,
					wet: false,
				});
			}
		}

		// Guarantee puzzle never starts already solved
		if (computeFlow().solved) {
			const cands = tiles.filter((t) => t.onPath && !t.jammed);
			if (cands.length) {
				const t = cands[Math.floor(Math.random() * cands.length)];
				t.rot = (t.rot + 1) % 4;
				t.targetAngle = -t.rot * (Math.PI / 2);
				t.currentAngle = t.targetAngle;
				t.pipePivot.rotation.y = t.targetAngle;
			}
		}

		updateFlowVisuals(false);
		setStatus();
	}

	function computeFlow() {
		const connected = new Set<string>();
		const st = tiles[idx(startRow, 0)];
		if (!st || !portsOf(st).includes(3)) return { connected, solved: false };
		const q: [number, number][] = [[startRow, 0]];
		connected.add(`${startRow},0`);
		while (q.length) {
			const [r, c] = q.shift()!;
			for (const d of portsOf(tiles[idx(r, c)])) {
				if (r === startRow && c === 0 && d === 3) continue;
				if (r === endRow && c === COLS - 1 && d === 1) continue;
				const nr = r + DR[d];
				const nc = c + DC[d];
				if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
				const opp = (d + 2) % 4;
				if (portsOf(tiles[idx(nr, nc)]).includes(opp)) {
					const nk = `${nr},${nc}`;
					if (!connected.has(nk)) {
						connected.add(nk);
						q.push([nr, nc]);
					}
				}
			}
		}
		const et = tiles[idx(endRow, COLS - 1)];
		return {
			connected,
			solved: connected.has(`${endRow},${COLS - 1}`) && portsOf(et).includes(1),
		};
	}

	function updateFlowVisuals(fromClick: boolean) {
		const { connected, solved: isSolved } = computeFlow();
		tiles.forEach((t) => {
			const wet = connected.has(`${t.row},${t.col}`);
			t.wet = wet;
			t.pipeMats.forEach((m) => {
				m.color.setHex(wet ? pal.pipeWet : pal.pipeIdle);
				m.emissive.setHex(wet && getTheme() === 'dark' ? 0x0f5132 : 0x000000);
			});
			t.flangeMats.forEach((m) => m.color.setHex(wet ? pal.flangeWet : pal.flangeIdle));
		});

		if (isSolved && !solved) {
			solved = true;
			fixedCount += 1;
			beaverHop = 1.0;
			hopperMat.color.setHex(pal.hopperWin);
			hopperMat.emissive.setHex(getTheme() === 'dark' ? 0x104c2f : 0x000000);
			spawnBurst(gridX(COLS - 1) + TILE * 0.72, PIPE_Y + 0.25, gridZ(endRow), pal.marbleGood, 16);
			sfx.win();
			setStatus(pick(WIN_QUIPS));
			if (nextBtn) nextBtn.hidden = false;
			return;
		}
		if (fromClick && !solved) setStatus();
	}

	function spawnBurst(x: number, y: number, z: number, color: number, count: number) {
		if (reducedMotion) return;
		const geo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
		const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35 });
		for (let i = 0; i < count; i++) {
			const m = new THREE.Mesh(geo, mat);
			m.position.set(x, y, z);
			m.castShadow = true;
			const a = Math.random() * Math.PI * 2;
			const sp = 1.0 + Math.random() * 2.1;
			fxGroup.add(m);
			particles.push({
				mesh: m,
				vx: Math.cos(a) * sp,
				vy: 2.2 + Math.random() * 2.4,
				vz: Math.sin(a) * sp,
				rx: (Math.random() - 0.5) * 9,
				ry: (Math.random() - 0.5) * 9,
				life: 0.7 + Math.random() * 0.4,
				maxLife: 1.1,
			});
		}
	}

	function spawnMarble() {
		const warn = Math.random() < 0.22;
		const mesh = new THREE.Mesh(
			warn ? new THREE.BoxGeometry(0.22, 0.22, 0.22) : new THREE.SphereGeometry(0.125, 14, 12),
			new THREE.MeshStandardMaterial({
				color: warn ? pal.marbleWarn : pal.marbleGood,
				roughness: 0.25,
				metalness: 0.1,
				emissive: getTheme() === 'dark' ? (warn ? 0x6b3a00 : 0x0f5132) : 0x000000,
			}),
		);
		mesh.castShadow = true;
		mesh.position.set(gridX(0) - TILE / 2, PIPE_Y + 0.16, gridZ(startRow));
		fxGroup.add(mesh);
		marbles.push({
			mesh,
			r: startRow,
			c: 0,
			enterDir: 3,
			exitDir: null,
			progress: 0,
			speed: solved ? 2.4 : 1.15,
			warn,
		});
	}

	// Raycasting interactions
	const raycaster = new THREE.Raycaster();
	const pointer = new THREE.Vector2();
	let targetCamX = 0;
	let targetCamZ = 0;

	function getIntersects(clientX: number, clientY: number) {
		const rect = renderer.domElement.getBoundingClientRect();
		pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
		pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
		raycaster.setFromCamera(pointer, camera);
		const targets: THREE.Object3D[] = [beaverHit, ...tiles.map((t) => t.hitMesh)];
		return raycaster.intersectObjects(targets, false);
	}

	function interactTile(i: number, delta: number) {
		if (solved) return;
		started = true;
		const t = tiles[i];
		if (t.jammed) {
			t.jammed = false;
			if (t.logMesh) {
				t.group.remove(t.logMesh);
				t.logMesh = null;
			}
			spawnBurst(gridX(t.col), PIPE_Y + 0.35, gridZ(t.row), pal.woodLog, 10);
			sfx.bonk();
			setStatus('Log cleared — twist the pipe.', 2.2);
			updateFlowVisuals(true);
			return;
		}
		t.rot = (t.rot + delta + 4) % 4;
		t.targetAngle -= delta * (Math.PI / 2); // negative Y = clockwise top-down
		sfx.clack();
		updateFlowVisuals(true);
	}

	renderer.domElement.addEventListener('pointermove', (e) => {
		const rect = renderer.domElement.getBoundingClientRect();
		const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
		const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
		if (!reducedMotion) {
			targetCamX = nx * 0.55;
			targetCamZ = ny * 0.28;
		}
		const hits = getIntersects(e.clientX, e.clientY);
		const hit = hits[0]?.object;
		if (hit?.userData.kind === 'tile' && !solved) {
			hoveredIdx = hit.userData.index;
			renderer.domElement.style.cursor = 'pointer';
		} else if (hit?.userData.kind === 'beaver') {
			hoveredIdx = -1;
			renderer.domElement.style.cursor = 'pointer';
		} else {
			hoveredIdx = -1;
			renderer.domElement.style.cursor = 'default';
		}
	});

	renderer.domElement.addEventListener('pointerleave', () => {
		hoveredIdx = -1;
		targetCamX = 0;
		targetCamZ = 0;
		renderer.domElement.style.cursor = 'default';
	});

	renderer.domElement.addEventListener('click', (e) => {
		const hits = getIntersects(e.clientX, e.clientY);
		const hit = hits[0]?.object;
		if (!hit) return;
		if (hit.userData.kind === 'beaver') {
			if (boopCooldown <= 0) {
				beaverHop = 0.7;
				boopCooldown = 0.35;
				sfx.boop();
				setStatus(pick(BOOP_QUIPS), 3.4);
			}
			return;
		}
		if (hit.userData.kind === 'tile') interactTile(hit.userData.index, 1);
	});

	renderer.domElement.addEventListener('contextmenu', (e) => {
		const hits = getIntersects(e.clientX, e.clientY);
		const hit = hits[0]?.object;
		if (hit?.userData.kind === 'tile') {
			e.preventDefault();
			interactTile(hit.userData.index, -1);
		}
	});

	// Theme sync observer (watches Day/Night toggle live!)
	function applyPalette() {
		pal = PALETTES[getTheme()];
		hemi.color.setHex(pal.bgHemiSky);
		hemi.groundColor.setHex(pal.bgHemiGround);
		keyLight.color.setHex(pal.keyColor);
		keyLight.intensity = pal.keyIntensity;
		rimLight.color.setHex(pal.rimColor);
		rimLight.intensity = pal.rimIntensity;
		ambient.intensity = pal.ambientIntensity;
		beaverLamp.intensity = pal.deskLamp;
		slabTopMat.color.setHex(pal.slab);
		slabSideMat.color.setHex(pal.slabSide);
		waterMat.color.setHex(pal.water);
		beaverFurMat.color.setHex(pal.beaverFur);
		beaverBellyMat.color.setHex(pal.beaverBelly);
		hatMat.color.setHex(pal.hat);
		treeMat.color.setHex(pal.tree);
		trunkMat.color.setHex(pal.trunk);
		woodLogMat.color.setHex(pal.woodLog);
		woodEndMat.color.setHex(pal.woodEnd);
		hopperMat.color.setHex(solved ? pal.hopperWin : pal.hopperIdle);
		hopperMat.emissive.setHex(solved && getTheme() === 'dark' ? 0x104c2f : 0x000000);
		tiles.forEach((t) => {
			(t.socketMesh.material as THREE.MeshStandardMaterial).color.setHex(pal.socket);
			t.pipeMats.forEach((m) => {
				m.color.setHex(t.wet ? pal.pipeWet : pal.pipeIdle);
				m.emissive.setHex(t.wet && getTheme() === 'dark' ? 0x0f5132 : 0x000000);
			});
			t.flangeMats.forEach((m) => m.color.setHex(t.wet ? pal.flangeWet : pal.flangeIdle));
		});
	}

	const themeObs = new MutationObserver(applyPalette);
	themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

	// Buttons
	hintBtn?.addEventListener('click', () => {
		if (solved) return;
		const jam = tiles.find((t) => t.onPath && t.jammed);
		const target = jam || tiles.find((t) => t.onPath && !matchesPorts(t.type, t.rot, t.req));
		if (!target) return;
		target.hoverLift = 0.28;
		setStatus(jam ? 'Clear the wooden log first.' : 'Try rotating the lifted pipe.', 2.2);
		sfx.clack();
	});

	newBtn?.addEventListener('click', () => {
		sfx.clack();
		buildLevel();
	});

	nextBtn?.addEventListener('click', () => {
		sfx.clack();
		level += 1;
		buildLevel();
	});

	soundBtn?.addEventListener('click', () => {
		muted = !muted;
		try {
			localStorage.setItem('bpg-muted', muted ? '1' : '0');
		} catch {}
		syncSoundLabel();
		if (!muted) sfx.clack();
	});

	// Resize observer
	const resize = () => {
		const w = canvasWrap.clientWidth || 640;
		const h = canvasWrap.clientHeight || 360;
		camera.aspect = w / h;
		camera.position.z = w < 520 ? 10.6 : 8.9;
		camera.position.y = w < 520 ? 8.8 : 7.6;
		camera.updateProjectionMatrix();
		renderer.setSize(w, h, false);
	};
	const ro = new ResizeObserver(resize);
	ro.observe(canvasWrap);

	// Main render loop
	let lastNow = performance.now();
	const riverBasePos = riverGeo.attributes.position.array.slice() as Float32Array;
	let rafId = 0;

	const tick = (now: number) => {
		rafId = requestAnimationFrame(tick);
		const dt = Math.min((now - lastNow) / 1000, 0.05);
		lastNow = now;
		animTime += dt;
		if (boopCooldown > 0) boopCooldown -= dt;

		if (statusOverride && statusTimer > 0) {
			statusTimer -= dt;
			if (statusTimer <= 0 && !solved) setStatus();
		}

		// Subtle camera parallax
		camera.position.x += (baseCamPos.x + targetCamX - camera.position.x) * Math.min(1, dt * 4);
		camera.position.y += ((canvasWrap.clientWidth < 520 ? 8.8 : 7.6) - camera.position.y) * Math.min(1, dt * 4);
		camera.lookAt(lookTarget.x + targetCamX * 0.15, lookTarget.y, lookTarget.z + targetCamZ * 0.15);

		// Water ripple
		if (!reducedMotion) {
			const posAttr = riverGeo.attributes.position;
			for (let i = 0; i < posAttr.count; i++) {
				const bx = riverBasePos[i * 3];
				const bz = riverBasePos[i * 3 + 2];
				posAttr.setY(i, Math.sin(bz * 2.2 + animTime * 2.4 + bx * 1.5) * 0.025);
			}
			posAttr.needsUpdate = true;
		}

		// Beaver idle breathing, hop & tail slap
		const breathe = Math.sin(animTime * 2.1) * 0.025;
		if (beaverHop > 0) {
			beaverHop = Math.max(0, beaverHop - dt * 2.0);
			beaverInner.position.y = Math.sin(beaverHop * Math.PI) * 0.38;
			tailPivot.rotation.z = Math.sin(beaverHop * Math.PI * 4) * 0.35;
		} else {
			beaverInner.position.y = breathe;
			tailPivot.rotation.z = Math.sin(animTime * 1.8) * 0.06;
		}
		if (beaverShake > 0) {
			beaverShake = Math.max(0, beaverShake - dt * 2.4);
			headGroup.rotation.y = Math.sin(beaverShake * Math.PI * 6) * 0.32;
			armPivot.rotation.z = Math.sin(beaverShake * Math.PI * 6) * 0.45;
		} else {
			headGroup.rotation.y = Math.sin(animTime * 0.9) * 0.1;
			armPivot.rotation.z = Math.sin(animTime * 1.4) * 0.06;
		}

		// Smooth pipe spring rotation & hover lift
		tiles.forEach((t, i) => {
			const diff = t.targetAngle - t.currentAngle;
			if (Math.abs(diff) > 0.001) {
				t.currentAngle += diff * Math.min(1, dt * 15);
				t.pipePivot.rotation.y = t.currentAngle;
			}
			const wantLift = i === hoveredIdx ? 0.11 : 0;
			t.hoverLift += (wantLift - t.hoverLift) * Math.min(1, dt * 10);
			t.pipePivot.position.y = t.hoverLift;
			const sm = t.socketMesh.material as THREE.MeshStandardMaterial;
			sm.color.setHex(i === hoveredIdx ? pal.socketHover : pal.socket);
		});

		// Marble spawning & path physics
		if (started) {
			spawnTimer -= dt;
			if (spawnTimer <= 0) {
				spawnMarble();
				spawnTimer = solved ? 0.55 : 1.7;
			}
		}

		const keepMarbles: Marble[] = [];
		for (const m of marbles) {
			const t = tiles[idx(m.r, m.c)];
			if (!t || !portsOf(t).includes(m.enterDir)) {
				spawnBurst(m.mesh.position.x, m.mesh.position.y, m.mesh.position.z, pal.marbleLeak, 6);
				fxGroup.remove(m.mesh);
				if (!solved) {
					beaverShake = 0.7;
					sfx.spill();
					setStatus(pick(LEAK_QUIPS), 2.4);
				}
				continue;
			}
			if (m.exitDir === null) {
				const outs = portsOf(t).filter((d) => d !== m.enterDir);
				if (m.r === endRow && m.c === COLS - 1 && portsOf(t).includes(1)) m.exitDir = 1;
				else if (outs.length) m.exitDir = outs[Math.floor(Math.random() * outs.length)];
				else m.exitDir = m.enterDir;
			}
			m.progress += dt * (solved ? 2.5 : m.speed);
			const cx = gridX(m.c);
			const cz = gridZ(m.r);
			const sx = cx + DC[m.enterDir] * (TILE / 2);
			const sz = cz + DR[m.enterDir] * (TILE / 2);
			const ex = cx + DC[m.exitDir] * (TILE / 2);
			const ez = cz + DR[m.exitDir] * (TILE / 2);
			const u = Math.min(1, m.progress);
			const inv = 1 - u;
			const px = inv * inv * sx + 2 * inv * u * cx + u * u * ex;
			const pz = inv * inv * sz + 2 * inv * u * cz + u * u * ez;
			m.mesh.position.set(px, PIPE_Y + 0.19 + t.hoverLift, pz);
			if (m.warn) {
				m.mesh.rotation.x += dt * 3;
				m.mesh.rotation.y += dt * 2.5;
			}

			if (m.progress >= 1) {
				if (m.r === endRow && m.c === COLS - 1 && m.exitDir === 1) {
					spawnBurst(ex + 0.35, PIPE_Y + 0.25, ez, pal.marbleGood, 4);
					fxGroup.remove(m.mesh);
					sfx.deliver();
					continue;
				}
				const nr = m.r + DR[m.exitDir];
				const nc = m.c + DC[m.exitDir];
				if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || !portsOf(tiles[idx(nr, nc)]).includes((m.exitDir + 2) % 4)) {
					spawnBurst(ex, PIPE_Y + 0.18, ez, pal.marbleLeak, 6);
					fxGroup.remove(m.mesh);
					if (!solved) {
						beaverShake = 0.7;
						sfx.spill();
						setStatus(pick(LEAK_QUIPS), 2.4);
					}
					continue;
				}
				m.r = nr;
				m.c = nc;
				m.enterDir = (m.exitDir + 2) % 4;
				m.exitDir = null;
				m.progress = 0;
			}
			keepMarbles.push(m);
		}
		marbles = keepMarbles;

		// Particles with gravity & slab bounce
		const keepParticles: Particle[] = [];
		for (const p of particles) {
			p.life -= dt;
			if (p.life <= 0) {
				fxGroup.remove(p.mesh);
				continue;
			}
			p.vy -= 8.5 * dt;
			p.mesh.position.x += p.vx * dt;
			p.mesh.position.y += p.vy * dt;
			p.mesh.position.z += p.vz * dt;
			p.mesh.rotation.x += p.rx * dt;
			p.mesh.rotation.y += p.ry * dt;
			if (p.mesh.position.y < 0.06 && Math.abs(p.mesh.position.x) < boardW / 2 && Math.abs(p.mesh.position.z) < boardD / 2) {
				p.mesh.position.y = 0.06;
				p.vy = -p.vy * 0.42;
				p.vx *= 0.72;
				p.vz *= 0.72;
			}
			p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
			keepParticles.push(p);
		}
		particles = keepParticles;

		renderer.render(scene, camera);
	};

	buildLevel();
	resize();
	rafId = requestAnimationFrame(tick);

	// Clean teardown on Astro navigation if needed
	window.addEventListener(
		'pagehide',
		() => {
			cancelAnimationFrame(rafId);
			themeObs.disconnect();
			ro.disconnect();
			renderer.dispose();
		},
		{ once: true },
	);
}
