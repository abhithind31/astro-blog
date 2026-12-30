import * as THREE from 'three';

type ScreenMode = 'zapak' | 'torrent' | 'vlc';

const CAPTIONS: Record<ScreenMode, string> = {
	zapak: '2012 · zapak.com - flash games & MP3s',
	torrent: 'utorrent - 700 MB on "broadband" (28-44 kB/s)',
	vlc: 'vlc - grainy 240p Bolivia Special',
};

const PALETTES = {
	light: {
		hemiSky: 0xfffdf8,
		hemiGround: 0xd8d2c6,
		keyColor: 0xfff5e4,
		keyIntensity: 2.0,
		rimColor: 0xdbeafe,
		rimIntensity: 0.65,
		ambient: 0.55,
		desk: 0xe6e2da,
		deskSide: 0xd1cbc0,
		mat: 0xcfcfc8,
		casing: 0xded9cf,
		bezel: 0xcbc5b9,
		keycap: 0xeeebe3,
		mouse: 0xd9d4ca,
		screenGlow: 0,
	},
	dark: {
		hemiSky: 0x9aa9bd,
		hemiGround: 0x191817,
		keyColor: 0xcfdbf0,
		keyIntensity: 1.05,
		rimColor: 0xf59e0b,
		rimIntensity: 0.55,
		ambient: 0.38,
		desk: 0x262523,
		deskSide: 0x1c1b19,
		mat: 0x1e1d1b,
		casing: 0x3b3935,
		bezel: 0x2d2b28,
		keycap: 0x45433e,
		mouse: 0x3a3834,
		screenGlow: 2.2,
	},
};

const VLC_QUOTES = [
	'“Ambitious, but rubbish.”',
	'“CLARKSON!!”',
	'“Oh cock.”',
	'“How hard can it be?”',
	'“Some say... his PC runs XP.”',
];

export function initRetroCRT(root: HTMLElement) {
	const canvasWrap = root.querySelector<HTMLElement>('[data-crt-wrap]');
	const captionEl = root.querySelector<HTMLElement>('[data-crt-caption]');
	const modeButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-crt-mode]'));
	if (!canvasWrap) return;

	let renderer: THREE.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
	} catch {
		canvasWrap.innerHTML =
			'<p style="font-family:var(--font-mono);font-size:0.82rem;color:var(--gray-11);text-align:center;padding:2.5rem 1rem;">WebGL unavailable - imagine a very chunky 2012 CRT humming right here.</p>';
		return;
	}

	const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;
	renderer.domElement.style.display = 'block';
	renderer.domElement.style.width = '100%';
	renderer.domElement.style.height = '100%';
	renderer.domElement.style.cursor = 'pointer';
	renderer.domElement.style.touchAction = 'manipulation';
	canvasWrap.appendChild(renderer.domElement);

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 40);
	camera.position.set(1.55, 2.35, 5.25);
	const lookTarget = new THREE.Vector3(0, 0.85, 0.05);
	camera.lookAt(lookTarget);

	// Lights
	const hemi = new THREE.HemisphereLight(0xfffdf8, 0xd8d2c6, 1.0);
	scene.add(hemi);
	const ambient = new THREE.AmbientLight(0xffffff, 0.5);
	scene.add(ambient);

	const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.0);
	keyLight.position.set(4.5, 7.2, 5.2);
	keyLight.castShadow = true;
	keyLight.shadow.mapSize.set(1024, 1024);
	const sh = 4.2;
	keyLight.shadow.camera.left = -sh;
	keyLight.shadow.camera.right = sh;
	keyLight.shadow.camera.top = sh;
	keyLight.shadow.camera.bottom = -sh;
	keyLight.shadow.bias = -0.0005;
	scene.add(keyLight);

	const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
	rimLight.position.set(-5, 4, -4);
	scene.add(rimLight);

	// Glowing screen bounce light (active in Night mode)
	const screenLight = new THREE.PointLight(0x7dd3fc, 0, 5.5, 1.4);
	screenLight.position.set(0, 1.05, 1.25);
	scene.add(screenLight);

	// Live Canvas2D texture rendered onto the CRT glass
	const screenCanvas = document.createElement('canvas');
	screenCanvas.width = 480;
	screenCanvas.height = 360;
	const sctx = screenCanvas.getContext('2d')!;
	const screenTex = new THREE.CanvasTexture(screenCanvas);
	screenTex.colorSpace = THREE.SRGBColorSpace;
	screenTex.minFilter = THREE.LinearFilter;
	screenTex.magFilter = THREE.LinearFilter;

	// Root group for subtle parallax
	const world = new THREE.Group();
	scene.add(world);

	const getTheme = (): 'light' | 'dark' =>
		document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
	let pal = PALETTES[getTheme()];

	const deskTopMat = new THREE.MeshStandardMaterial({ color: pal.desk, roughness: 0.9 });
	const deskSideMat = new THREE.MeshStandardMaterial({ color: pal.deskSide, roughness: 0.94 });
	const matMat = new THREE.MeshStandardMaterial({ color: pal.mat, roughness: 0.96 });
	const casingMat = new THREE.MeshStandardMaterial({ color: pal.casing, roughness: 0.56, metalness: 0.04 });
	const bezelMat = new THREE.MeshStandardMaterial({ color: pal.bezel, roughness: 0.6, metalness: 0.05 });
	const keycapMat = new THREE.MeshStandardMaterial({ color: pal.keycap, roughness: 0.62 });
	const mouseMat = new THREE.MeshStandardMaterial({ color: pal.mouse, roughness: 0.52 });
	const coneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea6a18, roughness: 0.42 });
	const coneWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 });
	const ledMat = new THREE.MeshStandardMaterial({
		color: 0x3dd68c,
		emissive: 0x22c55e,
		emissiveIntensity: 1.4,
		roughness: 0.25,
	});
	const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });

	// Minimal floating desk slab
	const desk = new THREE.Mesh(
		new THREE.BoxGeometry(4.6, 0.24, 3.0),
		[deskSideMat, deskSideMat, deskTopMat, deskSideMat, deskSideMat, deskSideMat],
	);
	desk.position.y = -0.12;
	desk.receiveShadow = true;
	desk.castShadow = true;
	world.add(desk);

	// Swivel stand base + neck
	const standBase = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.09, 1.02), bezelMat);
	standBase.position.set(0, 0.045, -0.35);
	standBase.castShadow = true;
	standBase.receiveShadow = true;
	world.add(standBase);

	const standNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.22, 16), bezelMat);
	standNeck.position.set(0, 0.19, -0.35);
	standNeck.castShadow = true;
	world.add(standNeck);

	// CRT monitor body
	const crt = new THREE.Group();
	crt.position.set(0, 1.02, -0.25);

	// Front boxy chassis
	const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.66, 0.92), casingMat);
	chassis.castShadow = true;
	chassis.receiveShadow = true;
	crt.add(chassis);

	// Chunky rear CRT tube bulge
	const rearTube = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.18, 0.78), casingMat);
	rearTube.position.set(0, -0.04, -0.78);
	rearTube.castShadow = true;
	crt.add(rearTube);

	const rearCap = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.74, 0.34), bezelMat);
	rearCap.position.set(0, -0.06, -1.25);
	rearCap.castShadow = true;
	crt.add(rearCap);

	// Front bezel frame
	const frontFrame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.54, 0.1), bezelMat);
	frontFrame.position.set(0, 0, 0.45);
	crt.add(frontFrame);

	// Live Screen Plane (click target!)
	const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.28), screenMat);
	screenMesh.position.set(0, 0.04, 0.506);
	screenMesh.userData = { kind: 'screen' };
	crt.add(screenMesh);

	// Subtle power LED + tiny buttons
	const led = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), ledMat);
	led.position.set(0.76, -0.68, 0.51);
	crt.add(led);

	[-0.14, 0.0, 0.14, 0.28].forEach((bx) => {
		const btn = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.03), casingMat);
		btn.position.set(bx + 0.3, -0.68, 0.51);
		crt.add(btn);
	});

	world.add(crt);

	// Chunky mechanical keyboard
	const kb = new THREE.Group();
	kb.position.set(-0.22, 0, 0.88);
	const kbBody = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.09, 0.68), casingMat);
	kbBody.position.y = 0.045;
	kbBody.castShadow = true;
	kbBody.receiveShadow = true;
	kb.add(kbBody);

	// Rows of matte keycaps
	const kGeo = new THREE.BoxGeometry(0.115, 0.045, 0.105);
	for (let r = 0; r < 4; r++) {
		for (let c = 0; c < 12; c++) {
			if (r === 3 && c >= 3 && c <= 7) continue; // spacebar slot
			const k = new THREE.Mesh(kGeo, keycapMat);
			k.position.set(-0.78 + c * 0.142, 0.105, -0.2 + r * 0.132);
			k.castShadow = true;
			kb.add(k);
		}
	}
	const space = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.105), keycapMat);
	space.position.set(-0.07, 0.105, -0.2 + 3 * 0.132);
	space.castShadow = true;
	kb.add(space);
	world.add(kb);

	// Mousepad + ball mouse
	const pad = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.018, 0.72), matMat);
	pad.position.set(1.36, 0.009, 0.88);
	pad.receiveShadow = true;
	world.add(pad);

	const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), mouseMat);
	mouse.scale.set(0.85, 0.45, 1.25);
	mouse.position.set(1.36, 0.06, 0.88);
	mouse.castShadow = true;
	world.add(mouse);

	// Tiny cheekily placed VLC traffic cone on the corner of the desk!
	const cone = new THREE.Group();
	const cBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.32), coneOrangeMat);
	cBase.position.y = 0.022;
	cBase.castShadow = true;
	cone.add(cBase);
	const cBody = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.34, 14), coneOrangeMat);
	cBody.position.y = 0.21;
	cBody.castShadow = true;
	cone.add(cBody);
	const cStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.088, 0.085, 14), coneWhiteMat);
	cStripe.position.y = 0.215;
	cone.add(cStripe);
	cone.position.set(-1.58, 0, 0.25);
	cone.rotation.y = 0.35;
	world.add(cone);

	// State for live CRT screens
	const order: ScreenMode[] = ['torrent', 'vlc', 'zapak'];
	let mode: ScreenMode = 'torrent';
	let t = 0;
	let torrentPct = 0.14;
	let torrentSpeed = 32.4;
	let speedTimer = 0;
	let quoteIdx = 0;
	let quoteTimer = 0;

	function setMode(next: ScreenMode) {
		mode = next;
		if (captionEl) captionEl.textContent = CAPTIONS[mode];
		modeButtons.forEach((b) => {
			const active = b.dataset.crtMode === mode;
			b.classList.toggle('is-active', active);
			b.setAttribute('aria-pressed', String(active));
		});
		if (mode === 'vlc') screenLight.color.setHex(0x93c5fd);
		else if (mode === 'torrent') screenLight.color.setHex(0x86efac);
		else screenLight.color.setHex(0x7dd3fc);
	}

	function drawScanlines(w: number, h: number, alpha = 0.11) {
		sctx.fillStyle = `rgba(0,0,0,${alpha})`;
		for (let y = 0; y < h; y += 3) {
			sctx.fillRect(0, y, w, 1);
		}
		// Soft CRT glass sheen
		const g = sctx.createLinearGradient(0, 0, w, h);
		g.addColorStop(0, 'rgba(255,255,255,0.09)');
		g.addColorStop(0.42, 'rgba(255,255,255,0)');
		g.addColorStop(1, 'rgba(0,0,0,0.14)');
		sctx.fillStyle = g;
		sctx.fillRect(0, 0, w, h);
	}

	function drawZapak(w: number, h: number) {
		// Classic XP blue bar + sky Zapak page
		sctx.fillStyle = '#edf4fc';
		sctx.fillRect(0, 0, w, h);
		sctx.fillStyle = '#1f5ec4';
		sctx.fillRect(0, 0, w, 34);
		sctx.fillStyle = '#ffffff';
		sctx.font = 'bold 14px system-ui, sans-serif';
		sctx.fillText('Zapak.com - Free Online Games', 14, 22);

		// Address bar
		sctx.fillStyle = '#dce7f5';
		sctx.fillRect(0, 34, w, 30);
		sctx.fillStyle = '#ffffff';
		sctx.fillRect(14, 40, w - 28, 18);
		sctx.fillStyle = '#334155';
		sctx.font = '11px ui-monospace, monospace';
		sctx.fillText('http://www.zapak.com/racing-games', 22, 53);

		// Header banner
		sctx.fillStyle = '#e85d04';
		sctx.fillRect(24, 80, w - 48, 56);
		sctx.fillStyle = '#fff';
		sctx.font = 'bold 28px system-ui, sans-serif';
		sctx.fillText('ZAPAK', 42, 118);
		sctx.font = '12px ui-monospace, monospace';
		sctx.fillText('NO.1 IN 2012 CYBER CAFES', 160, 114);

		// Little bouncing pixel car box
		sctx.fillStyle = '#1e293b';
		sctx.fillRect(24, 152, w - 48, 152);
		sctx.fillStyle = '#475569';
		sctx.fillRect(24, 266, w - 48, 38);
		const carX = 48 + ((t * 95) % (w - 150));
		const bounce = Math.sin(t * 14) * 1.6;
		sctx.fillStyle = '#facc15';
		sctx.fillRect(carX, 240 + bounce, 52, 20);
		sctx.fillRect(carX + 10, 228 + bounce, 28, 14);
		sctx.fillStyle = '#0f172a';
		sctx.beginPath();
		sctx.arc(carX + 12, 262, 7, 0, Math.PI * 2);
		sctx.arc(carX + 40, 262, 7, 0, Math.PI * 2);
		sctx.fill();

		sctx.fillStyle = '#e2e8f0';
		sctx.font = '12px ui-monospace, monospace';
		sctx.textAlign = 'center';
		sctx.fillText('Adobe Flash Player loading... (click screen)', w / 2, 198);
		sctx.textAlign = 'left';

		// XP taskbar
		sctx.fillStyle = '#245edb';
		sctx.fillRect(0, h - 28, w, 28);
		sctx.fillStyle = '#3b9f3f';
		sctx.fillRect(0, h - 28, 68, 28);
		sctx.fillStyle = '#fff';
		sctx.font = 'bold italic 13px system-ui, sans-serif';
		sctx.fillText('start', 16, h - 10);
	}

	function drawTorrent(w: number, h: number) {
		sctx.fillStyle = '#f4f4f1';
		sctx.fillRect(0, 0, w, h);

		// Classic XP window chrome
		const grad = sctx.createLinearGradient(0, 0, 0, 32);
		grad.addColorStop(0, '#0a5bd6');
		grad.addColorStop(1, '#2f80ed');
		sctx.fillStyle = grad;
		sctx.fillRect(0, 0, w, 32);
		sctx.fillStyle = '#fff';
		sctx.font = 'bold 13px system-ui, sans-serif';
		sctx.fillText('uTorrent 3.1 - Windows XP', 12, 21);

		// Column header
		sctx.fillStyle = '#e5e5e0';
		sctx.fillRect(0, 32, w, 26);
		sctx.fillStyle = '#444';
		sctx.font = '11px ui-monospace, monospace';
		sctx.fillText('NAME', 14, 49);
		sctx.fillText('SIZE', 268, 49);
		sctx.fillText('DOWN SPEED', 340, 49);

		// Selected download row
		sctx.fillStyle = '#dceafe';
		sctx.fillRect(8, 66, w - 16, 44);
		sctx.fillStyle = '#111827';
		sctx.font = 'bold 12px ui-monospace, monospace';
		sctx.fillText('Top_Gear_Bolivia_Special.avi', 18, 86);
		sctx.font = '11px ui-monospace, monospace';
		sctx.fillStyle = '#475569';
		sctx.fillText('700 MB', 268, 86);
		sctx.fillStyle = '#15803d';
		sctx.fillText(`${torrentSpeed.toFixed(1)} kB/s`, 340, 86);

		// Tiny progress bar
		sctx.fillStyle = '#d4d4ce';
		sctx.fillRect(18, 96, w - 36, 7);
		sctx.fillStyle = '#22a055';
		sctx.fillRect(18, 96, (w - 36) * torrentPct, 7);

		// Stats block
		sctx.fillStyle = '#27272a';
		sctx.font = '12px ui-monospace, monospace';
		const etaHrs = Math.max(1, Math.round(((1 - torrentPct) * 700 * 1024) / Math.max(8, torrentSpeed) / 3600));
		sctx.fillText(`Status: Downloading (${Math.round(torrentPct * 100)}%)`, 20, 148);
		sctx.fillText(`ETA:    ~${etaHrs}h ${14 + (Math.floor(t) % 41)}m`, 20, 174);
		sctx.fillText(`Seeds:  3 (of 19)`, 20, 200);
		sctx.fillText(`Note:   99% sure this is a racing game`, 20, 232);

		// Subtle speed graph box
		sctx.fillStyle = '#1e1e1c';
		sctx.fillRect(20, 250, w - 40, 62);
		sctx.strokeStyle = '#3dd68c';
		sctx.lineWidth = 2;
		sctx.beginPath();
		for (let i = 0; i <= 40; i++) {
			const gx = 20 + (i / 40) * (w - 40);
			const wave = Math.sin(i * 0.65 + t * 2.4) * 10 + Math.cos(i * 1.1 + t * 1.2) * 6;
			const gy = 286 - Math.max(4, Math.min(44, 18 + wave));
			if (i === 0) sctx.moveTo(gx, gy);
			else sctx.lineTo(gx, gy);
		}
		sctx.stroke();

		// XP taskbar
		sctx.fillStyle = '#245edb';
		sctx.fillRect(0, h - 28, w, 28);
		sctx.fillStyle = '#3b9f3f';
		sctx.fillRect(0, h - 28, 68, 28);
		sctx.fillStyle = '#fff';
		sctx.font = 'bold italic 13px system-ui, sans-serif';
		sctx.fillText('start', 16, h - 10);
		sctx.textAlign = 'right';
		sctx.font = '11px ui-monospace, monospace';
		sctx.fillText('2012 · 4:18 PM', w - 12, h - 10);
		sctx.textAlign = 'left';
	}

	function drawVLC(w: number, h: number) {
		// Top VLC bar
		sctx.fillStyle = '#222220';
		sctx.fillRect(0, 0, w, 28);
		sctx.fillStyle = '#f97316';
		sctx.beginPath();
		sctx.moveTo(16, 21);
		sctx.lineTo(22, 7);
		sctx.lineTo(28, 21);
		sctx.closePath();
		sctx.fill();
		sctx.fillStyle = '#e5e5e0';
		sctx.font = '11px ui-monospace, monospace';
		sctx.fillText('Top_Gear_Bolivia_Special.avi - VLC', 38, 18);

		// Grainy Bolivia mountain twilight sky
		const sky = sctx.createLinearGradient(0, 28, 0, h - 42);
		sky.addColorStop(0, '#3e5368');
		sky.addColorStop(0.55, '#8c8070');
		sky.addColorStop(1, '#585c4f');
		sctx.fillStyle = sky;
		sctx.fillRect(0, 28, w, h - 70);

		// Distant Andes peaks
		sctx.fillStyle = '#474f52';
		sctx.beginPath();
		sctx.moveTo(0, 220);
		sctx.lineTo(80, 128);
		sctx.lineTo(175, 195);
		sctx.lineTo(265, 112);
		sctx.lineTo(360, 178);
		sctx.lineTo(445, 134);
		sctx.lineTo(w, 185);
		sctx.lineTo(w, h - 42);
		sctx.lineTo(0, h - 42);
		sctx.closePath();
		sctx.fill();

		// Winding cliff road
		sctx.fillStyle = '#6e6556';
		sctx.fillRect(0, 240, w, 78);
		sctx.fillStyle = '#3f4b3c';
		sctx.beginPath();
		sctx.moveTo(0, 292);
		sctx.lineTo(w, 276);
		sctx.lineTo(w, h - 42);
		sctx.lineTo(0, h - 42);
		sctx.closePath();
		sctx.fill();

		// 3 tiny iconic SUV silhouettes (Range Rover, Land Cruiser, Suzuki Samurai!)
		const baseX = (t * 26) % (w + 180) - 90;
		const cars = [
			{ dx: 0, color: '#a3322a' }, // red
			{ dx: -66, color: '#5c7c48' }, // green
			{ dx: -124, color: '#c48f36' }, // beige/yellow
		];
		cars.forEach((c, i) => {
			const cx = baseX + c.dx;
			const bob = Math.sin(t * 7 + i * 2) * 1.2;
			sctx.fillStyle = c.color;
			sctx.fillRect(cx, 250 + bob, 44, 15);
			sctx.fillRect(cx + 6, 239 + bob, 26, 12);
			sctx.fillStyle = '#1f2937';
			sctx.beginPath();
			sctx.arc(cx + 10, 266, 5, 0, Math.PI * 2);
			sctx.arc(cx + 34, 266, 5, 0, Math.PI * 2);
			sctx.fill();
		});

		// Subtle 240p VHS grain dots
		sctx.fillStyle = 'rgba(255,255,255,0.06)';
		for (let i = 0; i < 65; i++) {
			sctx.fillRect(Math.random() * w, 28 + Math.random() * (h - 70), 2, 2);
		}

		// Subtitle quote
		sctx.font = 'bold 14px system-ui, sans-serif';
		sctx.textAlign = 'center';
		sctx.fillStyle = 'rgba(0,0,0,0.75)';
		sctx.fillText(VLC_QUOTES[quoteIdx], w / 2 + 1, h - 55);
		sctx.fillStyle = '#fef08a';
		sctx.fillText(VLC_QUOTES[quoteIdx], w / 2, h - 56);
		sctx.textAlign = 'left';

		// VLC scrubber bar
		sctx.fillStyle = '#1b1b1a';
		sctx.fillRect(0, h - 42, w, 42);
		sctx.fillStyle = '#3f3f3c';
		sctx.fillRect(16, h - 25, w - 32, 6);
		const prog = ((t * 0.04) % 1) * (w - 32);
		sctx.fillStyle = '#f97316';
		sctx.fillRect(16, h - 25, prog, 6);
		sctx.fillStyle = '#b5b3ad';
		sctx.font = '10px ui-monospace, monospace';
		sctx.fillText('240p · grainy · pure magic', 16, h - 8);
	}

	function drawScreen() {
		const w = screenCanvas.width;
		const h = screenCanvas.height;
		if (mode === 'zapak') drawZapak(w, h);
		else if (mode === 'torrent') drawTorrent(w, h);
		else drawVLC(w, h);
		drawScanlines(w, h);
		screenTex.needsUpdate = true;
	}

	// Theme sync
	function applyPalette() {
		pal = PALETTES[getTheme()];
		hemi.color.setHex(pal.hemiSky);
		hemi.groundColor.setHex(pal.hemiGround);
		keyLight.color.setHex(pal.keyColor);
		keyLight.intensity = pal.keyIntensity;
		rimLight.color.setHex(pal.rimColor);
		rimLight.intensity = pal.rimIntensity;
		ambient.intensity = pal.ambient;
		deskTopMat.color.setHex(pal.desk);
		deskSideMat.color.setHex(pal.deskSide);
		matMat.color.setHex(pal.mat);
		casingMat.color.setHex(pal.casing);
		bezelMat.color.setHex(pal.bezel);
		keycapMat.color.setHex(pal.keycap);
		mouseMat.color.setHex(pal.mouse);
		screenLight.intensity = pal.screenGlow;
	}

	const themeObs = new MutationObserver(applyPalette);
	themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

	// Interactions
	let targetRotY = 0;
	let targetRotX = 0;
	renderer.domElement.addEventListener('pointermove', (e) => {
		if (reducedMotion) return;
		const rect = renderer.domElement.getBoundingClientRect();
		const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
		const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
		targetRotY = nx * 0.22;
		targetRotX = ny * 0.06;
	});
	renderer.domElement.addEventListener('pointerleave', () => {
		targetRotY = 0;
		targetRotX = 0;
	});
	renderer.domElement.addEventListener('click', () => {
		const next = order[(order.indexOf(mode) + 1) % order.length];
		setMode(next);
	});
	modeButtons.forEach((btn) => {
		btn.addEventListener('click', () => {
			const m = btn.dataset.crtMode as ScreenMode;
			if (m) setMode(m);
		});
	});

	// Resize
	const resize = () => {
		const w = canvasWrap.clientWidth || 600;
		const h = canvasWrap.clientHeight || 340;
		camera.aspect = w / h;
		camera.position.z = w < 460 ? 6.1 : 5.25;
		camera.updateProjectionMatrix();
		renderer.setSize(w, h, false);
	};
	const ro = new ResizeObserver(resize);
	ro.observe(canvasWrap);

	setMode('torrent');
	resize();

	let last = performance.now();
	let drawAccum = 0;
	let rafId = 0;

	const tick = (now: number) => {
		rafId = requestAnimationFrame(tick);
		const dt = Math.min((now - last) / 1000, 0.05);
		last = now;
		t += dt;

		// Wobble torrent speed & slowly crawl progress
		speedTimer += dt;
		if (speedTimer > 0.75) {
			speedTimer = 0;
			torrentSpeed = 14 + Math.random() * 34;
			torrentPct = (torrentPct + 0.004) % 0.96;
		}
		quoteTimer += dt;
		if (quoteTimer > 3.2) {
			quoteTimer = 0;
			quoteIdx = (quoteIdx + 1) % VLC_QUOTES.length;
		}

		// Throttle 2D canvas texture redraw to ~20 fps (crisp & light on battery!)
		drawAccum += dt;
		if (drawAccum >= 0.05) {
			drawAccum = 0;
			drawScreen();
		}

		// Smooth diorama parallax
		world.rotation.y += (targetRotY - world.rotation.y) * Math.min(1, dt * 4.5);
		world.rotation.x += (targetRotX - world.rotation.x) * Math.min(1, dt * 4.5);
		renderer.render(scene, camera);
	};

	drawScreen();
	applyPalette();
	rafId = requestAnimationFrame(tick);

	window.addEventListener(
		'pagehide',
		() => {
			cancelAnimationFrame(rafId);
			themeObs.disconnect();
			ro.disconnect();
			screenTex.dispose();
			renderer.dispose();
		},
		{ once: true },
	);
}
