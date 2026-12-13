import { i as __toESM } from "../_runtime.mjs";
import { K as require_react, b as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { t as create } from "../_libs/zustand.mjs";
import { C as Scene, D as SpriteMaterial, E as Sprite, O as Vector2, S as SRGBColorSpace, T as SpotLight, _ as PerspectiveCamera, a as CanvasTexture, b as PointLight, c as CylinderGeometry, d as HemisphereLight, f as Line, g as MeshStandardMaterial, h as MeshBasicMaterial, i as BufferGeometry, k as Vector3, l as DirectionalLight, m as Mesh, n as BoxGeometry, o as CircleGeometry, p as LineBasicMaterial, r as BufferAttribute, s as Color, t as WebGLRenderer, u as Group, v as Plane, w as SphereGeometry, x as Raycaster, y as PlaneGeometry } from "../_libs/three.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-DWXrGq8c.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var CONV = .55;
function angleFactor(deg) {
	const d = Math.abs(deg - 45);
	return Math.max(.28, 1 - (d / 48) ** 2);
}
function createWorld(scenario, tipC) {
	return {
		time: 0,
		tipC,
		planeC: 25,
		dieC: 25,
		dieDamage: 0,
		fumes: 0,
		missFlux: -10,
		pads: scenario.pads.map((p) => ({
			id: p.id,
			temp: 25,
			solderMg: 0,
			flux: 0,
			wetting: 0,
			imc: 0,
			voidRisk: 0,
			lift: 0,
			burned: 0,
			oxidation: 0,
			bridged: false,
			wireCaptured: false,
			dwell: 0,
			eq: 25,
			contactH: 0,
			sens: 0
		}))
	};
}
function hitPad(scenario, x, y) {
	let best = null;
	let bestD = Infinity;
	for (const p of scenario.pads) {
		const cx = p.x + p.w / 2;
		const cy = p.y + p.h / 2;
		const rx = p.w / 2 + 14;
		const ry = p.h / 2 + 14;
		const nx = (x - cx) / rx;
		const ny = (y - cy) / ry;
		const d = nx * nx + ny * ny;
		if (d <= 1 && d < bestD) {
			best = p;
			bestD = d;
		}
	}
	return best;
}
function padRuntime(world, id) {
	return world.pads.find((p) => p.id === id);
}
function clamp(n, lo, hi) {
	return Math.max(lo, Math.min(hi, n));
}
function stepWorld(world, scenario, input, dt) {
	world.time += dt;
	world.tipC += (input.tipSet - world.tipC) * (1 - Math.exp(-dt / .55));
	const hit = input.inside ? hitPad(scenario, input.x, input.y) : null;
	const af = angleFactor(input.angle);
	if (input.flux && hit) {
		const rt = padRuntime(world, hit.id);
		if (rt) {
			rt.flux = clamp(rt.flux + .92, 0, 1);
			rt.oxidation = Math.max(0, rt.oxidation - .65);
		}
	} else if (input.flux) world.missFlux = world.time;
	let planeExchange = 0;
	let hottest = world.planeC;
	for (const def of scenario.pads) {
		const rt = padRuntime(world, def.id);
		const contacted = Boolean(hit && hit.id === def.id && input.contacting);
		const h = contacted ? (8 + input.pressure * 22) * af : 0;
		const pk = scenario.planeK * def.couple;
		const leak = pk * (rt.temp - world.planeC);
		const conv = CONV * (rt.temp - 25);
		let q = h * (world.tipC - rt.temp) - leak - conv;
		if (rt.flux > 0 && rt.temp > 120) q -= 1.4 * rt.flux;
		rt.temp = clamp(rt.temp + q / def.C * dt, 25, 460);
		rt.contactH = h;
		const denom = h + pk + CONV;
		rt.eq = (h * world.tipC + pk * world.planeC + CONV * 25) / denom;
		rt.sens = h > 0 ? h / denom : 0;
		rt.dwell = contacted ? rt.dwell + dt : 0;
		planeExchange += pk * (rt.temp - world.planeC);
		if (def.couplesDie) hottest = Math.max(hottest, rt.temp);
		if (contacted && input.feeding) {
			const accept = rt.temp > 209 ? 1 : .55;
			rt.solderMg += scenario.feedRate * dt * accept;
			if (rt.temp < 213) rt.voidRisk += .55 * dt;
		}
		if (rt.temp > 150 && rt.flux < .1) rt.oxidation += dt * .22;
		if (rt.flux > .45) rt.oxidation = Math.max(0, rt.oxidation - dt * .45);
		if (rt.temp > 130 && rt.flux > 0) rt.flux = Math.max(0, rt.flux - dt * .075 * (rt.temp / 220));
		if (rt.temp >= 217 && rt.flux > .08 && rt.solderMg > .035 && rt.oxidation < .85) {
			const ox = rt.oxidation > .45 ? .2 : 1;
			const rate = (.42 * rt.flux + .22) * (contacted ? 1 : .15) * ox * (.55 + .45 * af);
			rt.wetting = clamp(rt.wetting + rate * dt, 0, 1);
			rt.imc += dt * (.32 + Math.max(0, rt.temp - 217) / 55);
		}
		if (rt.temp > 270 && rt.flux < .12 && contacted) rt.voidRisk += .08 * dt;
		if (rt.temp > 292) {
			const over = (rt.temp - 292) / 52;
			const press = Math.max(0, input.pressure - .4);
			const weak = Math.max(.12, 1.2 - def.anchor);
			if (contacted) rt.lift = clamp(rt.lift + dt * over * press * weak * 2.5, 0, 1);
		}
		if (rt.temp > 348) rt.burned = clamp(rt.burned + dt * ((rt.temp - 348) / 70), 0, 1);
		if (!rt.bridged && rt.solderMg > def.bridgeAt) for (const nid of def.neighbors) {
			rt.bridged = true;
			const nb = padRuntime(world, nid);
			const nd = scenario.pads.find((p) => p.id === nid);
			if (nb && nd) {
				nb.bridged = true;
				nb.solderMg = Math.max(nb.solderMg, nd.bridgeAt * .55);
			}
		}
		if (def.wire && !rt.wireCaptured && rt.wetting > .45 && rt.solderMg >= .07 && rt.solderMg <= def.volHi + .02 && rt.lift < .28 && !rt.bridged) rt.wireCaptured = true;
	}
	const preheatPull = (input.preheat - world.planeC) * .28;
	const planeLoss = (world.planeC - 25) * .02;
	world.planeC = clamp(world.planeC + dt * (planeExchange / scenario.planeC + preheatPull - planeLoss), 25, 220);
	const dieSource = Math.max(world.planeC, hottest);
	world.dieC += dt * ((dieSource - world.dieC) * scenario.dieK - (world.dieC - 25) * .04);
	world.dieC = clamp(world.dieC, 25, 260);
	if (world.dieC > scenario.dieLimit) world.dieDamage += dt * (world.dieC - scenario.dieLimit) * .18;
	const fumeTarget = input.contacting && world.tipC > 280 ? 1 : 0;
	world.fumes += (fumeTarget - world.fumes) * (1 - Math.exp(-dt * 3));
}
function freshHaptics() {
	return {
		wasLiquid: false,
		wasBridged: false,
		wasLift: false,
		wasDie: false,
		captured: 0,
		shock: 0,
		event: null,
		eventAge: 10
	};
}
function clamp01$1(n) {
	return Math.max(0, Math.min(1, n));
}
function stepHaptics(mem, world, scenario, x, y, contacting, pressure, dt) {
	mem.shock = Math.max(0, mem.shock - dt * 2.4);
	mem.eventAge += dt;
	const hit = contacting ? hitPad(scenario, x, y) : null;
	const pad = hit ? world.pads.find((p) => p.id === hit.id) : void 0;
	const liquid = Boolean(pad && pad.temp >= 217);
	const bridged = world.pads.some((p) => p.bridged);
	const lifted = world.pads.some((p) => p.lift > .22);
	const dieHot = scenario.dieK >= .05 && world.dieC > scenario.dieLimit - 16;
	const captured = world.pads.filter((p) => p.wireCaptured).length;
	let event = null;
	if (contacting && liquid && !mem.wasLiquid) event = "liquidus";
	else if (bridged && !mem.wasBridged) event = "bridge";
	else if (lifted && !mem.wasLift) event = "lift";
	else if (dieHot && !mem.wasDie) event = "die";
	else if (captured > mem.captured) event = "capture";
	mem.wasLiquid = liquid;
	mem.wasBridged = bridged;
	mem.wasLift = lifted;
	mem.wasDie = dieHot;
	mem.captured = captured;
	if (event) {
		mem.event = event;
		mem.eventAge = 0;
		mem.shock = 1;
	}
	const shown = mem.eventAge < .7 ? mem.event : null;
	let strong = mem.shock * (event === "lift" || event === "die" || mem.event === "lift" ? 1 : .65);
	let weak = 0;
	let label = "Grip is quiet.";
	if (contacting && pad) {
		weak = clamp01$1(.12 + clamp01$1((pad.temp - 50) / 260) * .7 + (liquid ? .18 : 0));
		strong = Math.max(strong, pressure * .55 + mem.shock * .5);
		if (pad.lift > .15) strong = Math.max(strong, .75);
		if (dieHot) {
			strong = Math.max(strong, .45 + .4 * Math.abs(Math.sin(world.time * 18)));
			weak = Math.max(weak, .55);
		}
		if (shown === "liquidus") label = "Tick. The pad just went liquid. Feed now.";
		else if (shown === "bridge") label = "Double knock. Solder bridged a neighbor.";
		else if (shown === "lift") label = "Grind. The foil is tearing under the tip.";
		else if (shown === "die") label = "Fast pulse. Break contact. The die is climbing.";
		else if (shown === "capture") label = "Soft click. The wire tail wicked in.";
		else if (pad.lift > .15) label = "Harsh grind. Ease pressure before the pad lifts.";
		else if (dieHot) label = "Urgent pulse in the grip. The package is taking heat.";
		else if (liquid && pad.wetting > .5) label = "Smooth buzz. The fillet is wet. Lift off.";
		else if (liquid) label = "High buzz. Liquid metal. The face should feel slick.";
		else if (pad.temp > 140) label = "Rumble rising with the pad. Heat is in the handle.";
		else label = "Dull thump. Solid metal. Pressure only, no flow yet.";
	} else if (shown === "bridge") label = "Double knock. That board just bridged.";
	else if (shown === "lift") label = "Grind. A pad lifted.";
	else if (shown === "die") label = "The die alarm is still in the grip.";
	else if (shown === "test") label = "Test pulse. Strong motor, then heat channel.";
	return {
		strong: clamp01$1(strong),
		weak: clamp01$1(weak),
		label,
		event: shown,
		eventAge: mem.eventAge
	};
}
function gripIntensity(feel) {
	const kick = feel.event && feel.eventAge < .12 ? .22 : 0;
	return clamp01$1(feel.strong * .72 + feel.weak * .5 + kick);
}
function testPulse(mem) {
	mem.shock = 1;
	mem.event = "test";
	mem.eventAge = 0;
}
function pad(partial) {
	return partial;
}
var smdA = pad({
	id: "a",
	name: "A",
	x: 250,
	y: 270,
	w: 130,
	h: 84,
	shape: "rect",
	target: true,
	anchor: .9,
	C: 22,
	couple: .85,
	bridgeAt: 3.4,
	idealMg: 1.15,
	volLo: .55,
	volHi: 2.1,
	neighbors: ["b"],
	wire: false,
	couplesDie: false
});
var smdB = pad({
	...smdA,
	id: "b",
	name: "B",
	x: 620,
	y: 270,
	neighbors: ["a"]
});
function finePad(i) {
	const id = `p${i + 1}`;
	const neighbors = [];
	if (i > 0) neighbors.push(`p${i}`);
	if (i < 5) neighbors.push(`p${i + 2}`);
	return pad({
		id,
		name: String(i + 1),
		x: 280 + i * 78,
		y: 318,
		w: 46,
		h: 96,
		shape: "rect",
		target: i === 2,
		anchor: .7,
		C: 13,
		couple: 1.25,
		bridgeAt: .4,
		idealMg: .16,
		volLo: .07,
		volHi: .3,
		neighbors,
		wire: false,
		couplesDie: false
	});
}
function ball(col, row, target) {
	const id = `b${col}${row}`;
	const neighbors = [];
	if (col > 0) neighbors.push(`b${col - 1}${row}`);
	if (col < 2) neighbors.push(`b${col + 1}${row}`);
	if (row > 0) neighbors.push(`b${col}${row - 1}`);
	if (row < 2) neighbors.push(`b${col}${row + 1}`);
	return pad({
		id,
		name: target ? "A1" : `${"ABC"[col]}${row + 1}`,
		x: 360 + col * 110 - 26,
		y: 200 + row * 110 - 26,
		w: 52,
		h: 52,
		shape: "round",
		target,
		anchor: .8,
		C: 16,
		couple: 1.45,
		bridgeAt: .95,
		idealMg: .48,
		volLo: .22,
		volHi: .75,
		neighbors,
		wire: false,
		couplesDie: true
	});
}
var sense = (id, name, x, y, neighbors) => pad({
	id,
	name,
	x,
	y,
	w: 64,
	h: 44,
	shape: "rect",
	target: true,
	anchor: .34,
	C: 11,
	couple: .72,
	bridgeAt: .52,
	idealMg: .18,
	volLo: .08,
	volHi: .36,
	neighbors,
	wire: true,
	couplesDie: true
});
var SCENARIOS = [
	{
		id: "smd",
		index: "01",
		title: "0805 pull-up",
		kicker: "Large SMD",
		brief: "Two ENIG pads on a light trace. Flux both ends, cross 217°C, then feed a fillet. This board forgives dwell. It does not forgive feeding cold.",
		goal: "Both fillets wetted. No bridge, no scorched mask.",
		spec: "340°C · 45° · light pressure · no preheat",
		spanNote: "Field is about 8 mm across.",
		umPerPx: 12,
		barUm: 1e3,
		planeK: 3.1,
		planeC: 48,
		dieK: .02,
		dieLimit: 220,
		dieName: "Package",
		feedRate: .72,
		pour: "light",
		frame: {
			x: 140,
			y: 120,
			w: 720,
			h: 420
		},
		recommended: {
			tip: 340,
			angle: 45,
			pressure: .32,
			preheat: 25
		},
		pads: [smdA, smdB],
		pkg: {
			x: 400,
			y: 268,
			w: 200,
			h: 88,
			label: "R12  10k"
		},
		wires: [],
		vias: [{
			x: 210,
			y: 312
		}, {
			x: 800,
			y: 312
		}],
		silk: [{
			text: "R12",
			x: 470,
			y: 250
		}, {
			text: "PULL-UP",
			x: 430,
			y: 390
		}]
	},
	{
		id: "pitch",
		index: "02",
		title: "0.4 mm row",
		kicker: "Fine pitch",
		brief: "Six pads on a ground pour. Only pin 3 is the joint. The pour steals heat and the neighbors steal solder. One long feed bridges the row.",
		goal: "Wet pin 3 only. Any bridge fails the board.",
		spec: "370°C · 40° · very short feed · light pressure",
		spanNote: "Pad pitch on this view is 0.4 mm.",
		umPerPx: 5.1,
		barUm: 400,
		planeK: 8.4,
		planeC: 110,
		dieK: .03,
		dieLimit: 200,
		dieName: "Package",
		feedRate: .24,
		pour: "heavy",
		frame: {
			x: 220,
			y: 140,
			w: 580,
			h: 380
		},
		recommended: {
			tip: 372,
			angle: 40,
			pressure: .28,
			preheat: 40
		},
		pads: [
			0,
			1,
			2,
			3,
			4,
			5
		].map(finePad),
		pkg: {
			x: 300,
			y: 188,
			w: 400,
			h: 110,
			label: "U2"
		},
		wires: [],
		vias: [
			{
				x: 250,
				y: 470
			},
			{
				x: 760,
				y: 470
			},
			{
				x: 500,
				y: 160
			}
		],
		silk: [{
			text: "PIN 3",
			x: 430,
			y: 450
		}, {
			text: "0.4 mm",
			x: 250,
			y: 175
		}]
	},
	{
		id: "bga",
		index: "03",
		title: "Corner ball",
		kicker: "BGA proxy",
		brief: "One ball over a solid plane tied to the die. Cold iron never wets — the copper eats the heat. A long dwell walks that heat into the package. Preheat, then a short contact.",
		goal: "Reflow ball A1. Keep the die under its ceiling. Do not merge a neighbor.",
		spec: "Preheat 110°C · tip 365°C · 45° · short dwell",
		spanNote: "Ball pitch is 0.8 mm in this proxy.",
		umPerPx: 7.2,
		barUm: 800,
		planeK: 8.2,
		planeC: 170,
		dieK: .16,
		dieLimit: 150,
		dieName: "Die",
		feedRate: .36,
		pour: "heavy",
		frame: {
			x: 240,
			y: 70,
			w: 540,
			h: 460
		},
		recommended: {
			tip: 365,
			angle: 45,
			pressure: .34,
			preheat: 110
		},
		pads: [
			0,
			1,
			2
		].flatMap((row) => [
			0,
			1,
			2
		].map((col) => ball(col, row, col === 0 && row === 0))),
		pkg: {
			x: 300,
			y: 130,
			w: 400,
			h: 360,
			label: ""
		},
		wires: [],
		vias: [
			{
				x: 280,
				y: 120
			},
			{
				x: 720,
				y: 120
			},
			{
				x: 280,
				y: 520
			},
			{
				x: 720,
				y: 520
			}
		],
		silk: [{
			text: "A1",
			x: 348,
			y: 168
		}, {
			text: "GPU  PLANE",
			x: 450,
			y: 500
		}]
	},
	{
		id: "sense",
		index: "04",
		title: "Four sense wires",
		kicker: "Hair wire",
		brief: "Regulator island. SNS+, SNS−, RST, and EN are anchor-light pads with a tinned tail already dressed to each one. Capture the tail with a minimal fillet. The sense pair will bridge if you overfeed. One lifted pad scraps the card — modeled on fine-wire work beside a GPU regulator, where you only get the joint once.",
		goal: "Capture all four tails. No lift. No bridge between the sense pair.",
		spec: "330°C · 42° · pressure under 40% · flux every pad · tiny taps",
		spanNote: "Pads are under 0.4 mm. The tails are 40-gauge.",
		umPerPx: 4.6,
		barUm: 500,
		planeK: 6.1,
		planeC: 80,
		dieK: .08,
		dieLimit: 175,
		dieName: "VRM",
		feedRate: .3,
		pour: "island",
		frame: {
			x: 120,
			y: 60,
			w: 760,
			h: 500
		},
		recommended: {
			tip: 330,
			angle: 42,
			pressure: .28,
			preheat: 45
		},
		pads: [
			sense("sns+", "SNS+", 300, 230, ["sns-"]),
			sense("sns-", "SNS−", 300, 330, ["sns+"]),
			sense("rst", "RST", 560, 200, []),
			sense("en", "EN", 600, 400, [])
		],
		pkg: {
			x: 700,
			y: 210,
			w: 150,
			h: 180,
			label: "VRM"
		},
		wires: [
			{
				padId: "sns+",
				x1: 150,
				y1: 150
			},
			{
				padId: "sns-",
				x1: 150,
				y1: 190
			},
			{
				padId: "rst",
				x1: 150,
				y1: 250
			},
			{
				padId: "en",
				x1: 150,
				y1: 310
			}
		],
		vias: [{
			x: 480,
			y: 180
		}, {
			x: 500,
			y: 470
		}],
		silk: [{
			text: "SENSE ISLAND",
			x: 360,
			y: 130
		}, {
			text: "40 AWG",
			x: 160,
			y: 130
		}]
	}
];
function getScenario(id) {
	return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
function advise(world, scenario, input) {
	const hit = input.inside && input.contacting ? hitPad(scenario, input.x, input.y) : null;
	const rt = hit ? world.pads.find((p) => p.id === hit.id) : void 0;
	const def = hit;
	if (world.dieC > scenario.dieLimit) return {
		level: "danger",
		text: `${scenario.dieName} is past ${scenario.dieLimit}°C. This attempt is already scrap.`
	};
	if (scenario.dieK >= .05 && world.dieC > scenario.dieLimit - 16 && input.contacting) return {
		level: "danger",
		text: `${scenario.dieName} is at ${Math.round(world.dieC)}°C. Break contact before ${scenario.dieLimit}°C.`
	};
	const lifting = world.pads.find((p) => p.lift > .22);
	if (lifting && lifting.lift > .55) return {
		level: "danger",
		text: `${scenario.pads.find((p) => p.id === lifting.id)?.name ?? "Pad"} lifted. The foil tore. Reset and use less pressure.`
	};
	if (lifting) return {
		level: "warn",
		text: `${scenario.pads.find((p) => p.id === lifting.id)?.name ?? "Pad"} is starting to lift. Ease pressure under 40% and shorten the dwell.`
	};
	if (world.time - world.missFlux < 1.8) return {
		level: "info",
		text: "No pad under the iron. Land on the gold, then flux."
	};
	if (rt && def && input.feeding && rt.temp < 211) return {
		level: "warn",
		text: `Pad is ${Math.round(rt.temp)}°C, under the 217°C liquidus. Feeding now makes a cold blob.`
	};
	if (rt && def && rt.dwell > 1.05 && rt.temp < 209 && rt.eq < 223 && rt.sens > .05) {
		const need = 229 - rt.eq;
		const bump = Math.max(5, Math.ceil(need / Math.max(.2, rt.sens) / 5) * 5);
		return {
			level: "warn",
			text: `Pad is stalling near ${Math.round(rt.temp)}°C. The plane is sinking heat. Raise the tip about ${bump}°C, or preheat.`
		};
	}
	if (rt && rt.temp > 175 && rt.flux < .1 && rt.wetting < .45 && rt.oxidation > .25) return {
		level: "warn",
		text: "Flux is spent and the pad is oxidizing. Dab flux before you feed."
	};
	if (rt && def && rt.solderMg > def.bridgeAt * .72 && def.neighbors.length > 0 && !rt.bridged) return {
		level: "warn",
		text: "Volume is close to a bridge. Stop feeding."
	};
	if (rt && rt.bridged) return {
		level: "danger",
		text: "Solder bridged a neighbor. This board is scrap — reset and feed less."
	};
	if (input.contacting && Math.abs(input.angle - 45) > 18) return {
		level: "info",
		text: `Tip angle is ${Math.round(input.angle)}°. Flatten toward 45° so the face, not the point, transfers heat.`
	};
	if (rt && input.pressure > .6 && rt.temp > 250 && def && def.anchor < .6) return {
		level: "warn",
		text: "That pressure will lift a light pad. Stay under 40%."
	};
	if (rt && def && def.wire && !rt.wireCaptured && rt.wetting > .5 && rt.solderMg < .07) return {
		level: "info",
		text: "Pad is wet. One short tap tins the tail — a blob will not grab it."
	};
	if (rt && def && def.wire && rt.wireCaptured && input.contacting && rt.wetting > .62) return {
		level: "good",
		text: "Tail is captured. Sweep off along the pad and let it freeze."
	};
	if (rt && !def?.wire && rt.wetting > .7 && input.contacting && rt.solderMg > (def?.volLo ?? 0)) return {
		level: "good",
		text: "Fillet looks wet. Lift off along the pad before the mask scorches."
	};
	if (rt && rt.dwell > .4 && rt.temp < 217 && rt.eq > 225) return {
		level: "info",
		text: `Heat is arriving. Hold still — equilibrium is about ${Math.round(rt.eq)}°C.`
	};
	if (!input.contacting) {
		const open = scenario.pads.filter((p) => p.target).find((p) => {
			const s = world.pads.find((r) => r.id === p.id);
			if (!s) return true;
			if (p.wire) return !s.wireCaptured;
			return s.wetting < .6 || s.solderMg < p.volLo;
		});
		if (open) return {
			level: "info",
			text: `Land the face on ${open.name}. Flux first, then heat through 217°C before you feed.`
		};
	}
	return {
		level: "info",
		text: "Hold the face flat. Watch the pad cross 217°C, then feed."
	};
}
var DRILLS = {
	wet: {
		title: "Wetting",
		drill: "Flux, wait until the pad is past 217°C, feed once, and hold the face still for about a second."
	},
	volume: {
		title: "Volume",
		drill: "Feed in short taps. Stop when the fillet forms. Extra solder is how fine pads bridge."
	},
	imc: {
		title: "Intermetallic",
		drill: "The joint needs a little time above liquidus — not a glance, and not a soak. Leave within a few seconds of wetting."
	},
	void: {
		title: "Voids",
		drill: "Do not feed below liquidus. Flux first so the volatiles escape before the joint freezes."
	},
	lift: {
		title: "Pad lift",
		drill: "Pressure under 40%, angle near 45°, shorter dwell. The foil lets go before the tip does."
	},
	burn: {
		title: "Mask burn",
		drill: "The mask scorched. Drop the tip about 15°C and get off the pad once it wets."
	},
	bridge: {
		title: "Bridge",
		drill: "One tap, then look. On this pitch a second feed merges the neighbor. Reset and feed less."
	},
	wire: {
		title: "Wire capture",
		drill: "Tin the pad lightly and let the tail wick in. Too little never grabs; too much bridges or buries the wire."
	},
	die: {
		title: "Die ceiling",
		drill: "Preheat the plane so liquidus arrives on a short dwell. Long contact is what walks heat into the die."
	},
	hand: {
		title: "Hand",
		drill: "The tip trace is wandering. Rest the heel of your hand and hold the face still while it wets."
	},
	none: {
		title: "In spec",
		drill: "The joint would survive inspection. The thermal curve crossed liquidus and you left before the damage terms caught up."
	}
};
function clamp01(n) {
	return Math.max(0, Math.min(1, n));
}
function volumeScore(mg, lo, hi) {
	if (mg <= 0) return 0;
	if (mg < lo) return mg / lo;
	if (mg <= hi) return 1;
	return clamp01(1 - (mg - hi) / Math.max(.15, hi));
}
function imcScore(imc, wetting) {
	if (wetting < .35) return clamp01(imc / .8) * .45;
	if (imc < .7) return imc / .7;
	if (imc <= 5.5) return 1;
	return clamp01(1 - (imc - 5.5) / 6);
}
function handStat(samples) {
	const speeds = [];
	for (let i = 1; i < samples.length; i++) {
		const a = samples[i - 1];
		const b = samples[i];
		if (!a.contact || !b.contact) continue;
		const dt = Math.max(.05, b.t - a.t);
		speeds.push(Math.hypot(b.x - a.x, b.y - a.y) / dt);
	}
	if (speeds.length < 3) return 1;
	const mean = speeds.reduce((s, v) => s + v, 0) / speeds.length;
	const variance = speeds.reduce((s, v) => s + (v - mean) ** 2, 0) / speeds.length;
	const sd = Math.sqrt(variance);
	if (sd < 90) return 1;
	if (sd > 320) return .15;
	return clamp01(1 - (sd - 90) / 280);
}
function spectrumOf(values, bins) {
	const n = values.length;
	const out = Array.from({ length: bins }, () => 0);
	if (n < 6) return out;
	const mean = values.reduce((s, v) => s + v, 0) / n;
	for (let k = 1; k <= bins; k++) {
		let re = 0;
		let im = 0;
		for (let i = 0; i < n; i++) {
			const ang = 2 * Math.PI * k * i / n;
			const v = values[i] - mean;
			re += v * Math.cos(ang);
			im -= v * Math.sin(ang);
		}
		out[k - 1] = Math.hypot(re, im) / n;
	}
	return out;
}
function grade(world, scenario, samples) {
	const padGrades = scenario.pads.map((def) => {
		const rt = world.pads.find((p) => p.id === def.id);
		return {
			id: def.id,
			name: def.name,
			wetting: rt.wetting,
			solderMg: rt.solderMg,
			lift: rt.lift,
			burned: rt.burned,
			imc: rt.imc,
			voidRisk: rt.voidRisk,
			bridged: rt.bridged,
			wireCaptured: rt.wireCaptured,
			wire: def.wire,
			target: def.target
		};
	});
	const targets = scenario.pads.filter((p) => p.target);
	const rows = targets.map((def) => {
		return {
			def,
			rt: world.pads.find((p) => p.id === def.id)
		};
	});
	const mean = (fn) => rows.reduce((s, row) => s + fn(row), 0) / Math.max(1, rows.length);
	const boardBridged = world.pads.some((p) => p.bridged);
	const wet = mean(({ rt }) => rt.wetting >= .62 ? 1 : rt.wetting / .62);
	const volume = mean(({ def, rt }) => volumeScore(rt.solderMg, def.volLo, def.volHi));
	const imc = mean(({ rt }) => imcScore(rt.imc, rt.wetting));
	const voids = mean(({ rt }) => clamp01(1 - rt.voidRisk / .85));
	const lift = mean(({ rt }) => rt.lift < .12 ? 1 : rt.lift > .65 ? 0 : 1 - (rt.lift - .12) / .53);
	const burn = mean(({ rt }) => clamp01(1 - rt.burned / .45));
	const bridge = boardBridged ? 0 : 1;
	const wire = targets.some((t) => t.wire) ? Math.min(...rows.filter(({ def }) => def.wire).map(({ rt }) => rt.wireCaptured ? 1 : rt.wetting > .4 ? .2 : 0)) : 1;
	const die = scenario.dieK < .05 ? 1 : world.dieDamage < .08 ? 1 : clamp01(1 - world.dieDamage / 1.1);
	const hand = handStat(samples);
	const metrics = [
		{
			id: "wet",
			label: "Wetting",
			value: wet,
			detail: wet > .8 ? "Fillet flowed" : "Incomplete wet"
		},
		{
			id: "volume",
			label: "Volume",
			value: volume,
			detail: `${mean(({ rt }) => rt.solderMg).toFixed(2)} mg mean`
		},
		{
			id: "imc",
			label: "IMC",
			value: imc,
			detail: imc > .8 ? "In the window" : "Thin or overcooked"
		},
		{
			id: "void",
			label: "Voids",
			value: voids,
			detail: voids > .75 ? "Clean freeze" : "Cold feed or starved flux"
		},
		{
			id: "lift",
			label: "Anchor",
			value: lift,
			detail: lift > .8 ? "Foil held" : "Pad lifted"
		},
		{
			id: "burn",
			label: "Mask",
			value: burn,
			detail: burn > .8 ? "Clean" : "Scorched"
		},
		{
			id: "bridge",
			label: "Bridge",
			value: bridge,
			detail: bridge > .9 ? "Clear" : "Shorted neighbor"
		}
	];
	if (targets.some((t) => t.wire)) metrics.push({
		id: "wire",
		label: "Tails",
		value: wire,
		detail: wire > .9 ? "All captured" : "A tail did not wick in"
	});
	if (scenario.dieK >= .05) metrics.push({
		id: "die",
		label: scenario.dieName,
		value: die,
		detail: die > .9 ? `Under ${scenario.dieLimit}°C` : `Peaked ${Math.round(world.dieC)}°C`
	});
	metrics.push({
		id: "hand",
		label: "Hand",
		value: hand,
		detail: hand > .75 ? "Steady face" : "Tip wander"
	});
	const weights = {
		wet: .22,
		volume: .14,
		imc: .1,
		void: .08,
		lift: .14,
		burn: .06,
		bridge: .12,
		wire: .16,
		die: .14,
		hand: .06
	};
	let wsum = 0;
	let acc = 0;
	for (const m of metrics) {
		const w = weights[m.id] ?? .05;
		wsum += w;
		acc += w * m.value;
	}
	let score = Math.round(acc / wsum * 100);
	if (world.pads.some((p) => p.lift > .65)) score = Math.min(score, 36);
	if (boardBridged) score = Math.min(score, 42);
	if (scenario.dieK >= .05 && world.dieDamage > .85) score = Math.min(score, 40);
	if (targets.some((t) => t.wire) && wire < .5) score = Math.min(score, 68);
	score = Math.round(clamp01(score / 100) * 100);
	const letter = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 55 ? "D" : "F";
	const passed = score >= 75;
	const severity = [
		"die",
		"lift",
		"bridge",
		"wire",
		"wet",
		"volume",
		"void",
		"burn",
		"imc",
		"hand"
	];
	let worst = metrics.find((m) => m.id !== "hand") ?? metrics[0];
	for (const m of metrics) {
		if (m.id === "hand") continue;
		const worse = m.value < worst.value - .02;
		const tied = Math.abs(m.value - worst.value) <= .02 && severity.indexOf(m.id) < severity.indexOf(worst.id);
		if (worse || tied) worst = m;
	}
	const primary = DRILLS[score >= 85 ? "none" : worst.value >= .85 ? "none" : worst.id] ?? DRILLS.none;
	const spec = spectrumOf(samples.map((s) => s.padC), 12);
	const peak = Math.max(...spec, 1e-4);
	const high = spec.slice(7).reduce((s, v) => s + v, 0);
	const low = spec.slice(0, 3).reduce((s, v) => s + v, 0);
	const spectral = samples.length < 8 ? "Not enough trace to read a spectrum. Dwell long enough for a curve." : high > low * 1.15 ? "High-frequency energy in the pad curve — the iron was hunting. A steady dwell reads as a low-frequency ramp." : "Spectrum sits in the low bins: a single ramp through liquidus, which is what you want.";
	return {
		score,
		letter,
		passed,
		metrics,
		pads: padGrades,
		primary,
		spectrum: spec.map((v) => v / peak),
		note: spectral
	};
}
var RECORD_KEY = "padline.records.v1";
var hands = {
	x: 315,
	y: 312,
	inside: true,
	contacting: false,
	feeding: false,
	flux: false,
	pressureOverride: null
};
var hapticMem = freshHaptics();
var benchLoop = {
	xr: false,
	frame: {
		x: 140,
		y: 120,
		w: 720,
		h: 420
	},
	phase: () => "run",
	run: (_dt) => {}
};
var quietFeel = {
	strong: 0,
	weak: 0,
	label: "Grip is quiet.",
	event: null,
	eventAge: 10
};
var session = {
	scenario: getScenario("smd"),
	world: createWorld(getScenario("smd"), 340),
	traces: [],
	traceAcc: 0,
	feel: quietFeel
};
var firstPad = session.scenario.pads[0];
hands.x = firstPad.x + firstPad.w / 2;
hands.y = firstPad.y + firstPad.h / 2;
benchLoop.frame = session.scenario.frame;
function snapshot() {
	const scenario = session.scenario;
	const hit = hands.inside ? hitPad(scenario, hands.x, hands.y) : null;
	const fallback = scenario.pads.find((p) => p.target) ?? scenario.pads[0];
	return {
		time: session.world.time,
		tipC: session.world.tipC,
		planeC: session.world.planeC,
		dieC: session.world.dieC,
		dieDamage: session.world.dieDamage,
		activeId: hit?.id ?? fallback.id,
		hitId: hit?.id ?? null,
		pads: session.world.pads.map((p) => ({ ...p }))
	};
}
function toolFrom(get) {
	return {
		x: hands.x,
		y: hands.y,
		inside: hands.inside,
		contacting: hands.contacting,
		feeding: hands.feeding,
		flux: false,
		tipSet: get().tipSet,
		angle: get().angle,
		pressure: hands.pressureOverride ?? get().pressure,
		preheat: get().preheat
	};
}
function placeIron(scenario) {
	const pad = scenario.pads.find((p) => p.target) ?? scenario.pads[0];
	hands.x = pad.x + pad.w / 2;
	hands.y = pad.y + pad.h / 2;
	hands.inside = true;
	hands.contacting = false;
	hands.feeding = false;
	hands.flux = false;
}
function bootScenario(id, tip) {
	const scenario = getScenario(id);
	session.scenario = scenario;
	session.world = createWorld(scenario, tip);
	session.traces = [];
	session.traceAcc = 0;
	session.feel = quietFeel;
	Object.assign(hapticMem, freshHaptics());
	benchLoop.frame = scenario.frame;
	placeIron(scenario);
}
var useBench = create((set, get) => ({
	scenarioId: session.scenario.id,
	phase: "run",
	tipSet: 340,
	angle: 45,
	pressure: .32,
	preheat: 25,
	ir: false,
	hapticsOn: false,
	feel: quietFeel,
	coach: {
		level: "info",
		text: "Land the face on pad A. Flux first, then heat through 217°C before you feed."
	},
	result: null,
	records: {},
	snap: snapshot(),
	setTip: (tipSet) => set({ tipSet }),
	setAngle: (angle) => set({ angle }),
	setPressure: (pressure) => set({ pressure }),
	setPreheat: (preheat) => set({ preheat }),
	toggleIr: () => set({ ir: !get().ir }),
	toggleHaptics: () => set({ hapticsOn: !get().hapticsOn }),
	setRecords: (records) => set({ records }),
	load: (id) => {
		bootScenario(id, get().tipSet);
		const coach = advise(session.world, session.scenario, toolFrom(get));
		set({
			scenarioId: id,
			phase: "run",
			result: null,
			snap: snapshot(),
			coach,
			feel: quietFeel
		});
	},
	applySpec: () => {
		const r = session.scenario.recommended;
		set({
			tipSet: r.tip,
			angle: r.angle,
			pressure: r.pressure,
			preheat: r.preheat
		});
	},
	inspect: () => {
		if (get().phase !== "run") return;
		hands.contacting = false;
		hands.feeding = false;
		const result = grade(session.world, session.scenario, session.traces);
		const id = session.scenario.id;
		const prev = get().records[id];
		const records = {
			...get().records,
			[id]: {
				attempts: (prev?.attempts ?? 0) + 1,
				best: Math.max(prev?.best ?? 0, result.score)
			}
		};
		try {
			localStorage.setItem(RECORD_KEY, JSON.stringify(records));
		} catch {}
		set({
			phase: "debrief",
			result,
			records,
			snap: snapshot()
		});
	},
	publish: () => {
		if (get().phase !== "run") return;
		const coach = advise(session.world, session.scenario, toolFrom(get));
		set({
			snap: snapshot(),
			coach,
			feel: session.feel
		});
	}
}));
benchLoop.phase = () => useBench.getState().phase;
function stepFrame(dt, flux) {
	const state = useBench.getState();
	if (state.phase !== "run") return;
	const input = {
		...toolFrom(() => state),
		flux
	};
	stepWorld(session.world, session.scenario, input, dt);
	session.traceAcc += dt;
	if (session.traceAcc >= .1) {
		session.traceAcc -= .1;
		const targets = session.scenario.pads.filter((p) => p.target);
		const padC = targets.reduce((sum, def) => {
			return sum + (session.world.pads.find((p) => p.id === def.id)?.temp ?? 0);
		}, 0) / Math.max(1, targets.length);
		session.traces.push({
			t: session.world.time,
			tipC: session.world.tipC,
			planeC: session.world.planeC,
			dieC: session.world.dieC,
			padC,
			x: hands.x,
			y: hands.y,
			contact: hands.contacting,
			feed: hands.feeding
		});
		if (session.traces.length > 1600) session.traces.shift();
	}
}
var S = .01;
var heatStops = [
	[25, new Color("#142033")],
	[90, new Color("#1d4e62")],
	[160, new Color("#8a3030")],
	[215, new Color("#d06830")],
	[280, new Color("#f0c078")],
	[400, new Color("#fff6e4")]
];
var tmp = new Color();
var ndc = new Vector2();
var hitPoint = new Vector3();
var raycaster = new Raycaster();
var boardPlane = new Plane(new Vector3(0, 1, 0), 0);
function heat(t, out) {
	let i = 0;
	while (i < heatStops.length - 2 && t > heatStops[i + 1][0]) i++;
	const [t0, c0] = heatStops[i];
	const [t1, c1] = heatStops[i + 1];
	const u = Math.max(0, Math.min(1, (t - t0) / Math.max(1, t1 - t0)));
	return out.copy(c0).lerp(c1, u);
}
function board(x, y, h = 0) {
	return new Vector3((x - 500) * S, h, (y - 320) * S);
}
function makeLabel(text) {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 64;
	const ctx = canvas.getContext("2d");
	if (!ctx) return new Sprite();
	ctx.clearRect(0, 0, 256, 64);
	ctx.fillStyle = "#eceae4";
	ctx.font = "500 28px IBM Plex Sans, sans-serif";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(text, 128, 32);
	const map = new CanvasTexture(canvas);
	map.colorSpace = SRGBColorSpace;
	const sprite = new Sprite(new SpriteMaterial({
		map,
		transparent: true,
		depthWrite: false
	}));
	sprite.scale.set(.9, .22, 1);
	return sprite;
}
var activePick = null;
/** Quad UV with v = 0 at the bottom of the visible image. */
function scopePick(u, v) {
	if (!activePick) return null;
	return activePick(u * 2 - 1, v * 2 - 1);
}
function createScope(canvas) {
	const renderer = new WebGLRenderer({
		canvas,
		antialias: true,
		alpha: false,
		preserveDrawingBuffer: true
	});
	renderer.setClearColor(460808, 1);
	renderer.outputColorSpace = SRGBColorSpace;
	renderer.toneMapping = 2;
	renderer.toneMappingExposure = 1.35;
	const scene = new Scene();
	scene.background = new Color("#070808");
	const camera = new PerspectiveCamera(28, 1, .05, 40);
	const root = new Group();
	scene.add(root);
	const hemi = new HemisphereLight(16052714, 1722936, 1.6);
	const key = new DirectionalLight(16250094, 3.2);
	key.position.set(2.2, 6, 3.4);
	new DirectionalLight(12964058, 1.4).position.set(-3, 2.5, -2);
	const spot = new SpotLight(16774890, 80, 18, .5, .4, 1);
	const ground = new Mesh(new PlaneGeometry(48, 48), new MeshStandardMaterial({
		color: "#21745c",
		emissive: "#0e3a2c",
		emissiveIntensity: .7,
		roughness: .9,
		metalness: .02
	}));
	ground.rotation.x = -Math.PI / 2;
	ground.position.y = -.082;
	scene.add(ground);
	const iron = new Group();
	const shaftMat = new MeshStandardMaterial({
		color: "#8e979f",
		metalness: .82,
		roughness: .28
	});
	const shaft = new Mesh(new CylinderGeometry(.07, .09, 2.2, 16), shaftMat);
	shaft.position.y = 1.1;
	const tipMat = new MeshStandardMaterial({
		color: "#c5ccd4",
		metalness: .7,
		roughness: .35,
		emissive: "#000000"
	});
	const tip = new Mesh(new BoxGeometry(.28, .18, .1), tipMat);
	tip.position.y = .08;
	const faceMat = new MeshStandardMaterial({
		color: "#d5dbe2",
		metalness: .55,
		roughness: .4,
		emissive: "#000000"
	});
	const face = new Mesh(new BoxGeometry(.34, .035, .14), faceMat);
	face.position.y = .012;
	const tipLight = new PointLight(16760986, 0, 1.4);
	tipLight.position.set(0, .08, 0);
	iron.add(shaft, tip, face, tipLight);
	scene.add(iron);
	const fumeMat = new SpriteMaterial({
		map: fumeTexture(),
		transparent: true,
		depthWrite: false,
		color: "#e6e1d4"
	});
	const fumes = [
		0,
		1,
		2,
		3
	].map(() => {
		const sprite = new Sprite(fumeMat.clone());
		sprite.visible = false;
		scene.add(sprite);
		return sprite;
	});
	let pads = [];
	let bridges = [];
	let wires = [];
	let builtId = "";
	let yaw = 0;
	let pitch = 0;
	let zoom = 1;
	const copperColor = new Color("#d9c7a2");
	const warmTint = new Color("#f0b48a");
	const solderSolid = new Color("#8d939a");
	const solderLiquid = new Color("#f2f0ea");
	const tipHot = new Color("#ffd7b0");
	const tipBase = new Color("#c5ccd4");
	function clearRoot() {
		for (const child of [...root.children]) {
			root.remove(child);
			child.traverse((obj) => {
				const mesh = obj;
				mesh.geometry?.dispose();
				const mat = mesh.material;
				if (Array.isArray(mat)) mat.forEach((m) => disposeMat(m));
				else if (mat) disposeMat(mat);
			});
		}
		pads = [];
		bridges = [];
		wires = [];
	}
	function build(scenario) {
		clearRoot();
		builtId = scenario.id;
		const frame = scenario.frame;
		const cx = frame.x + frame.w / 2;
		const cy = frame.y + frame.h / 2;
		const deck = new Mesh(new BoxGeometry(frame.w * S, .08, frame.h * S), new MeshStandardMaterial({
			color: scenario.pour === "light" ? "#2f8f72" : "#257a62",
			emissive: "#114233",
			emissiveIntensity: .55,
			roughness: .78,
			metalness: .06
		}));
		deck.position.copy(board(cx, cy, -.04));
		root.add(deck);
		if (scenario.pour === "island") {
			const island = new Mesh(new BoxGeometry((frame.w - 200) * S, .012, (frame.h - 130) * S), new MeshStandardMaterial({
				color: "#184838",
				roughness: .8,
				metalness: .08
			}));
			island.position.copy(board(frame.x + 80 + (frame.w - 200) / 2, frame.y + 70 + (frame.h - 130) / 2, .006));
			root.add(island);
		}
		for (const via of scenario.vias) {
			const hole = new Mesh(new CylinderGeometry(.035, .035, .02, 10), new MeshStandardMaterial({
				color: "#1a120c",
				metalness: .4,
				roughness: .5
			}));
			hole.position.copy(board(via.x, via.y, .012));
			root.add(hole);
		}
		if (scenario.pkg) {
			const p = scenario.pkg;
			const tall = scenario.id === "bga";
			const hgt = tall ? .2 : .18;
			const body = new Mesh(new BoxGeometry(p.w * S, hgt, p.h * S), new MeshStandardMaterial({
				color: "#1c2128",
				roughness: .55,
				metalness: .22
			}));
			body.position.copy(board(p.x + p.w / 2, p.y + p.h / 2, tall ? .28 : hgt / 2 + .02));
			root.add(body);
			if (p.label) {
				const tag = makeLabel(p.label);
				tag.position.copy(board(p.x + p.w / 2, p.y + p.h / 2, .14));
				root.add(tag);
			}
		}
		const seen = /* @__PURE__ */ new Set();
		for (const def of scenario.pads) {
			const geo = def.shape === "round" ? new CylinderGeometry(def.w * S / 2, def.w * S / 2, .045, 24) : new BoxGeometry(def.w * S, .045, def.h * S);
			const copperMat = new MeshStandardMaterial({
				color: copperColor,
				metalness: .72,
				roughness: .32
			});
			const copper = new Mesh(geo, copperMat);
			copper.position.copy(board(def.x + def.w / 2, def.y + def.h / 2, .028));
			root.add(copper);
			const solderMat = new MeshStandardMaterial({
				color: solderSolid,
				metalness: .8,
				roughness: .42
			});
			const solder = new Mesh(new SphereGeometry(1, 18, 12), solderMat);
			solder.visible = false;
			root.add(solder);
			const fluxMat = new MeshStandardMaterial({
				color: "#c49440",
				transparent: true,
				opacity: .28,
				roughness: .4,
				metalness: .05
			});
			const flux = new Mesh(new CircleGeometry(1, 20), fluxMat);
			flux.rotation.x = -Math.PI / 2;
			flux.visible = false;
			root.add(flux);
			const scorchMat = new MeshBasicMaterial({
				color: "#5c2a18",
				transparent: true,
				opacity: 0,
				depthWrite: false
			});
			const scorch = new Mesh(new CircleGeometry(1, 18), scorchMat);
			scorch.rotation.x = -Math.PI / 2;
			root.add(scorch);
			if (def.target && scenario.id !== "smd") {
				const name = makeLabel(def.name);
				name.position.copy(board(def.x + def.w / 2, def.y - 16, .16));
				root.add(name);
			}
			pads.push({
				def,
				copper,
				solder,
				flux,
				scorch,
				copperMat,
				solderMat,
				fluxMat,
				scorchMat
			});
			for (const nid of def.neighbors) {
				const key = [def.id, nid].sort().join("|");
				if (seen.has(key)) continue;
				seen.add(key);
				const mat = new MeshStandardMaterial({
					color: solderLiquid,
					metalness: .75,
					roughness: .3
				});
				const mesh = new Mesh(new CylinderGeometry(.03, .03, 1, 8), mat);
				mesh.geometry.rotateX(Math.PI / 2);
				mesh.visible = false;
				root.add(mesh);
				bridges.push({
					a: def.id,
					b: nid,
					mesh,
					mat
				});
			}
		}
		for (const wire of scenario.wires) {
			const geo = new BufferGeometry();
			const attr = new BufferAttribute(/* @__PURE__ */ new Float32Array(24), 3);
			geo.setAttribute("position", attr);
			const line = new Line(geo, new LineBasicMaterial({ color: "#c5ccd4" }));
			line.frustumCulled = false;
			root.add(line);
			wires.push({
				padId: wire.padId,
				line,
				attr
			});
		}
		for (const silk of scenario.silk) {
			const tag = makeLabel(silk.text);
			tag.position.copy(board(silk.x, silk.y, .04));
			tag.scale.set(1.1, .26, 1);
			root.add(tag);
		}
		const bar = scenario.barUm / scenario.umPerPx * S;
		const barMesh = new Mesh(new BoxGeometry(Math.max(.04, bar), .008, .012), new MeshStandardMaterial({
			color: "#e6e1d4",
			roughness: .5,
			metalness: .1
		}));
		barMesh.position.copy(board(frame.x + 28, frame.y + frame.h - 28, .02));
		barMesh.position.x += bar / 2;
		root.add(barMesh);
		const scaleTag = makeLabel(scenario.barUm >= 1e3 ? `${scenario.barUm / 1e3} mm` : `${scenario.barUm} µm`);
		scaleTag.position.copy(barMesh.position);
		scaleTag.position.y += .12;
		root.add(scaleTag);
	}
	function placeCamera(scenario, inspecting) {
		const frame = scenario.frame;
		const target = board(frame.x + frame.w / 2, frame.y + frame.h / 2, 0);
		const aspect = camera.aspect || 1;
		const vFov = camera.fov * Math.PI / 180;
		const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
		const dist = Math.max(frame.h * S / 2 / Math.tan(vFov / 2), frame.w * S / 2 / Math.tan(hFov / 2)) * .86 * zoom;
		const elev = Math.max(.42, Math.min(1.2, .72 + (inspecting ? pitch : 0)));
		const az = inspecting ? yaw : .22;
		camera.position.set(target.x + Math.sin(az) * Math.cos(elev) * dist, target.y + Math.sin(elev) * dist, target.z + Math.cos(az) * Math.cos(elev) * dist);
		camera.lookAt(target);
		spot.position.set(target.x + .2, target.y + 3.2, target.z + .4);
		spot.target.position.copy(target);
	}
	function pickNdc(ndcX, ndcY) {
		ndc.set(ndcX, ndcY);
		raycaster.setFromCamera(ndc, camera);
		const hit = raycaster.ray.intersectPlane(boardPlane, hitPoint);
		if (!hit) return null;
		return {
			x: hit.x / S + 500,
			y: hit.z / S + 320
		};
	}
	activePick = pickNdc;
	function render(frame) {
		const rect = canvas.getBoundingClientRect();
		if (rect.width < 2 || rect.height < 2) return;
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		const w = Math.floor(rect.width * dpr);
		const h = Math.floor(rect.height * dpr);
		if (canvas.width !== w || canvas.height !== h) {
			renderer.setPixelRatio(dpr);
			renderer.setSize(rect.width, rect.height, false);
			camera.aspect = rect.width / Math.max(1, rect.height);
			camera.updateProjectionMatrix();
		}
		if (builtId !== frame.scenario.id) {
			yaw = 0;
			pitch = 0;
			zoom = 1;
			build(frame.scenario);
		}
		placeCamera(frame.scenario, frame.inspecting);
		const { world, scenario } = frame;
		const byId = new Map(world.pads.map((p) => [p.id, p]));
		for (const view of pads) {
			const rt = byId.get(view.def.id);
			if (!rt) continue;
			const lift = rt.lift;
			view.copper.position.y = .028 + lift * .09;
			view.copper.rotation.z = -lift * .45;
			view.copper.rotation.x = lift * .2;
			const warm = Math.max(0, Math.min(1, (rt.temp - 40) / 300));
			if (frame.ir) {
				heat(rt.temp, tmp);
				view.copperMat.color.copy(tmp);
				view.copperMat.emissive.copy(tmp);
				view.copperMat.emissiveIntensity = .85;
				view.copperMat.metalness = .05;
			} else {
				view.copperMat.color.copy(copperColor).lerp(warmTint, warm * .55);
				view.copperMat.emissive.set("#3a140c");
				view.copperMat.emissiveIntensity = warm * .22;
				view.copperMat.metalness = .72;
			}
			const vol = Math.min(1.6, rt.solderMg / Math.max(.05, view.def.idealMg));
			const liquid = rt.temp >= 217;
			view.solder.visible = rt.solderMg > .02;
			const spread = (.45 + rt.wetting * .7) * Math.max(view.def.w, view.def.h) * S * .42 * Math.max(.35, vol);
			const tall = (liquid ? .55 - rt.wetting * .22 : .32) * Math.max(.35, vol);
			view.solder.scale.set(spread, tall, spread * (view.def.shape === "round" ? 1 : .82));
			view.solder.position.set(view.copper.position.x, .02 + tall * .55, view.copper.position.z);
			if (frame.ir) {
				heat(rt.temp, view.solderMat.color);
				view.solderMat.emissive.copy(view.solderMat.color);
				view.solderMat.emissiveIntensity = .9;
			} else {
				view.solderMat.color.copy(liquid || rt.wetting > .55 ? solderLiquid : solderSolid);
				view.solderMat.emissive.set(liquid ? "#5a3a28" : "#000000");
				view.solderMat.emissiveIntensity = liquid ? .35 : 0;
				view.solderMat.roughness = liquid ? .16 : .48;
				view.solderMat.metalness = liquid ? .92 : .62;
			}
			view.flux.visible = rt.flux > .05 && !frame.ir;
			view.flux.position.set(view.copper.position.x, .02, view.copper.position.z);
			view.flux.scale.set(view.def.w * S * .62, view.def.h * S * .62, 1);
			view.fluxMat.opacity = .08 + rt.flux * .28;
			view.scorch.position.set(view.copper.position.x, .015, view.copper.position.z);
			view.scorch.scale.set(Math.max(view.def.w, view.def.h) * S * .9, Math.max(view.def.w, view.def.h) * S * .9, 1);
			view.scorchMat.opacity = frame.ir ? 0 : Math.min(.75, rt.burned);
		}
		for (const bridge of bridges) {
			const left = byId.get(bridge.a);
			const right = byId.get(bridge.b);
			const show = Boolean((left?.bridged || right?.bridged) && (left?.solderMg || 0) + (right?.solderMg || 0) > .05);
			bridge.mesh.visible = show;
			if (!show) continue;
			const da = scenario.pads.find((p) => p.id === bridge.a);
			const db = scenario.pads.find((p) => p.id === bridge.b);
			if (!da || !db) continue;
			const pa = board(da.x + da.w / 2, da.y + da.h / 2, .04);
			const pb = board(db.x + db.w / 2, db.y + db.h / 2, .04);
			bridge.mesh.position.copy(pa).lerp(pb, .5);
			bridge.mesh.scale.set(1, 1, Math.max(.05, pa.distanceTo(pb)));
			bridge.mesh.lookAt(pb);
			const hot = Math.max(left?.temp ?? 25, right?.temp ?? 25);
			if (frame.ir) heat(hot, bridge.mat.color);
			else bridge.mat.color.copy(hot >= 217 ? solderLiquid : solderSolid);
		}
		for (const wire of wires) {
			const spec = scenario.wires.find((w) => w.padId === wire.padId);
			const def = scenario.pads.find((p) => p.id === wire.padId);
			const rt = byId.get(wire.padId);
			if (!spec || !def || !rt) continue;
			const endY = rt.wireCaptured ? .03 : .07;
			const x0 = spec.x1;
			const y0 = spec.y1;
			const x1 = def.x + def.w / 2;
			const y1 = def.y + def.h / 2;
			for (let i = 0; i < 8; i++) {
				const t = i / 7;
				const sag = Math.sin(t * Math.PI) * .04;
				const x = x0 + (x1 - x0) * t;
				const y = y0 + (y1 - y0) * t;
				wire.attr.setXYZ(i, (x - 500) * S, endY + (1 - t) * .05 - sag, (y - 320) * S);
			}
			wire.attr.needsUpdate = true;
			wire.line.material.color.set(rt.wireCaptured ? "#f2f0ea" : "#c5ccd4");
		}
		const a = frame.angle * Math.PI / 180;
		iron.position.copy(board(frame.x, frame.y, frame.contacting ? .02 - frame.pressure * .008 : .11));
		iron.rotation.order = "YXZ";
		iron.rotation.set(Math.PI / 2 - a, -.9, 0);
		const tipHeat = Math.max(0, Math.min(1, (world.tipC - 180) / 220));
		if (frame.ir) {
			heat(world.tipC, tipMat.emissive);
			tipMat.emissiveIntensity = .9;
			faceMat.emissive.copy(tipMat.emissive);
			faceMat.emissiveIntensity = .9;
		} else {
			tipMat.color.copy(tipBase).lerp(tipHot, tipHeat);
			tipMat.emissive.set("#ffb080");
			tipMat.emissiveIntensity = tipHeat * .45;
			faceMat.emissive.set("#fff1d4");
			faceMat.emissiveIntensity = tipHeat * (frame.contacting ? .7 : .2);
		}
		tipLight.intensity = frame.contacting ? .25 + tipHeat * 1.1 : tipHeat * .15;
		key.intensity = frame.ir ? .45 : 3.2;
		spot.intensity = frame.ir ? 8 : 80;
		hemi.intensity = frame.ir ? .25 : 1.6;
		const smoking = world.fumes > .05 && frame.contacting && !frame.ir;
		fumes.forEach((sprite, i) => {
			sprite.visible = smoking;
			if (!smoking) return;
			const ph = (world.time * .35 + i * .23) % 1;
			sprite.position.copy(iron.position);
			sprite.position.y += .12 + ph * .45;
			sprite.position.x += Math.sin(i * 2.1) * .06;
			sprite.position.z += .05 + i * .02;
			const s = .08 + ph * .16;
			sprite.scale.set(s, s, 1);
			sprite.material.opacity = (1 - ph) * world.fumes * .35;
		});
		renderer.render(scene, camera);
	}
	return {
		render,
		pickClient: (clientX, clientY, rect) => {
			return pickNdc((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height * 2 - 1));
		},
		orbit: (dx, dy) => {
			yaw += dx * .005;
			pitch += dy * .004;
		},
		zoomBy: (deltaY) => {
			zoom = Math.max(.55, Math.min(1.85, zoom * (deltaY > 0 ? 1.06 : .94)));
		},
		resetView: () => {
			yaw = 0;
			pitch = 0;
			zoom = 1;
		},
		dispose: () => {
			if (activePick === pickNdc) activePick = null;
			clearRoot();
			shaft.geometry.dispose();
			tip.geometry.dispose();
			face.geometry.dispose();
			shaftMat.dispose();
			tipMat.dispose();
			faceMat.dispose();
			fumeMat.map?.dispose();
			fumeMat.dispose();
			for (const sprite of fumes) sprite.material.dispose();
			renderer.dispose();
		}
	};
}
function disposeMat(mat) {
	mat.map?.dispose();
	mat.dispose();
}
function fumeTexture() {
	const canvas = document.createElement("canvas");
	canvas.width = 64;
	canvas.height = 64;
	const ctx = canvas.getContext("2d");
	if (!ctx) return new CanvasTexture(canvas);
	const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
	g.addColorStop(0, "rgba(236,234,228,0.7)");
	g.addColorStop(1, "rgba(236,234,228,0)");
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, 64, 64);
	const tex = new CanvasTexture(canvas);
	tex.colorSpace = SRGBColorSpace;
	return tex;
}
function xrSystem() {
	return navigator.xr ?? null;
}
/** XR input gamepads. These do not show up in navigator.getGamepads(). */
var xrPads = [];
var active = null;
function headsetLinked() {
	return active !== null;
}
function rotate(q, v) {
	const { x, y, z, w } = q;
	const [vx, vy, vz] = v;
	const tx = 2 * (y * vz - z * vy);
	const ty = 2 * (z * vx - x * vz);
	const tz = 2 * (x * vy - y * vx);
	return [
		vx + w * tx + (y * tz - z * ty),
		vy + w * ty + (z * tx - x * tz),
		vz + w * tz + (x * ty - y * tx)
	];
}
var QUAD = {
	z: -1.25,
	x0: -.82,
	x1: .82,
	y0: 1.02,
	y1: 1.94
};
function aimFromRay(pos, dir) {
	if (Math.abs(dir[2]) < 1e-4) return false;
	const t = (QUAD.z - pos.z) / dir[2];
	if (t < .05 || t > 4) return false;
	const x = pos.x + dir[0] * t;
	const y = pos.y + dir[1] * t;
	if (x < QUAD.x0 || x > QUAD.x1 || y < QUAD.y0 || y > QUAD.y1) return false;
	const hit = scopePick((x - QUAD.x0) / (QUAD.x1 - QUAD.x0), (y - QUAD.y0) / (QUAD.y1 - QUAD.y0));
	const frame = benchLoop.frame;
	if (!hit || hit.x < frame.x || hit.x > frame.x + frame.w || hit.y < frame.y || hit.y > frame.y + frame.h) return false;
	hands.x = hit.x;
	hands.y = hit.y;
	hands.inside = true;
	return true;
}
function compile(context, type, src) {
	const shader = context.createShader(type);
	if (!shader) throw new Error("No shader");
	context.shaderSource(shader, src);
	context.compileShader(shader);
	if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) throw new Error(context.getShaderInfoLog(shader) || "Shader failed");
	return shader;
}
function makeGl(context) {
	const vs = compile(context, context.VERTEX_SHADER, `attribute vec3 aPos; attribute vec2 aUv; uniform mat4 uProj; uniform mat4 uView; varying vec2 vUv;
     void main(){ vUv = aUv; gl_Position = uProj * uView * vec4(aPos, 1.0); }`);
	const fs = compile(context, context.FRAGMENT_SHADER, `precision mediump float; uniform sampler2D uTex; varying vec2 vUv;
     void main(){ gl_FragColor = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y)); }`);
	const program = context.createProgram();
	if (!program) throw new Error("No program");
	context.attachShader(program, vs);
	context.attachShader(program, fs);
	context.linkProgram(program);
	if (!context.getProgramParameter(program, context.LINK_STATUS)) throw new Error(context.getProgramInfoLog(program) || "Link failed");
	const positions = new Float32Array([
		QUAD.x0,
		QUAD.y0,
		QUAD.z,
		QUAD.x1,
		QUAD.y0,
		QUAD.z,
		QUAD.x0,
		QUAD.y1,
		QUAD.z,
		QUAD.x1,
		QUAD.y0,
		QUAD.z,
		QUAD.x1,
		QUAD.y1,
		QUAD.z,
		QUAD.x0,
		QUAD.y1,
		QUAD.z
	]);
	const uvs = new Float32Array([
		0,
		0,
		1,
		0,
		0,
		1,
		1,
		0,
		1,
		1,
		0,
		1
	]);
	const buf = context.createBuffer();
	context.bindBuffer(context.ARRAY_BUFFER, buf);
	context.bufferData(context.ARRAY_BUFFER, positions, context.STATIC_DRAW);
	const uvb = context.createBuffer();
	context.bindBuffer(context.ARRAY_BUFFER, uvb);
	context.bufferData(context.ARRAY_BUFFER, uvs, context.STATIC_DRAW);
	context.useProgram(program);
	const posLoc = context.getAttribLocation(program, "aPos");
	const uvLoc = context.getAttribLocation(program, "aUv");
	context.bindBuffer(context.ARRAY_BUFFER, buf);
	context.enableVertexAttribArray(posLoc);
	context.vertexAttribPointer(posLoc, 3, context.FLOAT, false, 0, 0);
	context.bindBuffer(context.ARRAY_BUFFER, uvb);
	context.enableVertexAttribArray(uvLoc);
	context.vertexAttribPointer(uvLoc, 2, context.FLOAT, false, 0, 0);
	const tex = context.createTexture();
	if (!tex) throw new Error("No texture");
	context.bindTexture(context.TEXTURE_2D, tex);
	context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.LINEAR);
	context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
	context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
	return {
		program,
		tex
	};
}
async function toggleHeadset(board) {
	if (active) {
		const ending = active;
		active = null;
		benchLoop.xr = false;
		hands.pressureOverride = null;
		xrPads.length = 0;
		await ending.end();
		return "Headset unlinked. The bench is flat again.";
	}
	const xr = xrSystem();
	if (!xr) return "This browser has no WebXR. Arm haptics for a gamepad or this phone.";
	if (!await xr.isSessionSupported("immersive-vr").catch(() => false)) return "No immersive headset from here. Open Padline in the headset browser.";
	const context = document.createElement("canvas").getContext("webgl", { xrCompatible: true });
	if (!context || !("createShader" in context)) return "WebGL is unavailable, so the headset view cannot start.";
	await context.makeXRCompatible?.();
	let session;
	try {
		session = await xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
	} catch (err) {
		const msg = err instanceof Error ? err.message : "";
		if (/not allowed|denied|secure|permission/i.test(msg)) return "The headset was blocked from this frame. Open Padline in the headset browser and press Headset again.";
		return msg || "The headset did not start.";
	}
	const layer = new globalThis.XRWebGLLayer(session, context);
	await session.updateRenderState({ baseLayer: layer });
	let space;
	try {
		space = await session.requestReferenceSpace("local-floor");
	} catch {
		space = await session.requestReferenceSpace("local");
	}
	const { program, tex } = makeGl(context);
	const uProj = context.getUniformLocation(program, "uProj");
	const uView = context.getUniformLocation(program, "uView");
	active = session;
	benchLoop.xr = true;
	session.addEventListener("end", () => {
		active = null;
		benchLoop.xr = false;
		hands.pressureOverride = null;
		hands.contacting = false;
		xrPads.length = 0;
	});
	let last = performance.now();
	const tick = (time, frame) => {
		if (active !== session) return;
		const now = time || performance.now();
		const dt = Math.min(.05, (now - last) / 1e3);
		last = now;
		const inputs = session.inputSources ?? [];
		xrPads.length = 0;
		let triggered = false;
		let squeeze = 0;
		for (const source of inputs) {
			const trigger = source.gamepad?.buttons[0];
			const grip = source.gamepad?.buttons[1];
			if (source.gamepad) xrPads.push({
				pad: source.gamepad,
				live: (trigger?.value ?? 0) > .2 || (grip?.value ?? 0) > .12
			});
			const pose = frame.getPose(source.targetRaySpace, space);
			if (pose && trigger && trigger.value > .35) {
				const dir = rotate(pose.transform.orientation, [
					0,
					0,
					-1
				]);
				if (aimFromRay(pose.transform.position, dir)) triggered = true;
			}
			if (grip) squeeze = Math.max(squeeze, grip.value);
		}
		hands.contacting = triggered && benchLoop.phase() === "run";
		hands.pressureOverride = inputs.length ? .18 + squeeze * .62 : null;
		benchLoop.run(dt);
		const pose = frame.getViewerPose(space);
		const base = layer;
		const fb = layer.framebuffer;
		context.bindFramebuffer(context.FRAMEBUFFER, fb);
		context.useProgram(program);
		if (board.width > 0) {
			context.bindTexture(context.TEXTURE_2D, tex);
			context.texImage2D(context.TEXTURE_2D, 0, context.RGBA, context.RGBA, context.UNSIGNED_BYTE, board);
		}
		if (pose) for (const view of pose.views) {
			const vp = base.getViewport(view);
			context.viewport(vp.x, vp.y, vp.width, vp.height);
			context.uniformMatrix4fv(uProj, false, view.projectionMatrix);
			context.uniformMatrix4fv(uView, false, view.transform.inverse.matrix);
			context.drawArrays(context.TRIANGLES, 0, 6);
		}
		session.requestAnimationFrame(tick);
	};
	session.requestAnimationFrame(tick);
	return "Linked. Trigger is contact. Squeeze is force. The grip follows the bus.";
}
var hapticBus = {
	sink: "none",
	feel: {
		strong: 0,
		weak: 0,
		label: "Grip is quiet.",
		event: null,
		eventAge: 10
	}
};
function actuatorOf(pad) {
	if (pad.vibrationActuator) return pad.vibrationActuator;
	return pad.hapticActuators?.[0] ?? null;
}
var lastPlay = 0;
var lastBuzz = 0;
var lastGrip = 0;
var gripHot = false;
function pattern(event) {
	if (event === "lift") return [
		50,
		30,
		90
	];
	if (event === "die") return [
		28,
		24,
		28,
		24,
		28
	];
	if (event === "bridge") return [
		36,
		40,
		36
	];
	if (event === "capture") return [18];
	if (event === "liquidus") return [26];
	return [22];
}
function resetActuator(pad) {
	actuatorOf(pad)?.reset().catch(() => {});
}
function pulseGrip(pad, intensity, duration, feel) {
	const act = actuatorOf(pad);
	if (!act) return;
	if (act.pulse) {
		act.pulse(intensity, duration).catch(() => {});
		return;
	}
	act.playEffect("dual-rumble", {
		duration,
		strongMagnitude: Math.min(1, feel.strong),
		weakMagnitude: Math.min(1, feel.weak)
	}).catch(() => {});
}
function driveGrip(feel, now, edge) {
	if (!(headsetLinked() || xrPads.length > 0)) {
		gripHot = false;
		return false;
	}
	const intensity = gripIntensity(feel);
	if (intensity < .04) {
		if (gripHot) {
			gripHot = false;
			for (const entry of xrPads) resetActuator(entry.pad);
		}
		return true;
	}
	if (xrPads.length === 0) return true;
	if (!edge && now - lastGrip < 40) return true;
	lastGrip = now;
	gripHot = true;
	const alarm = feel.event === "die" || feel.event === "bridge" || feel.event === "lift";
	const anyLive = xrPads.some((entry) => entry.live);
	for (const entry of xrPads) {
		const scale = alarm || !anyLive || entry.live ? 1 : .28;
		pulseGrip(entry.pad, Math.min(1, intensity * scale), edge ? 70 : 60, feel);
	}
	return true;
}
function driveHaptics(feel, dt, armed) {
	hapticBus.feel = feel;
	if (!armed) {
		if (gripHot) silenceHaptics();
		hapticBus.sink = "idle";
		return;
	}
	const now = performance.now();
	const edge = Boolean(feel.event) && feel.eventAge <= dt + .002;
	const canVibrate = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
	if (canVibrate && edge && feel.event) navigator.vibrate(pattern(feel.event));
	else if (canVibrate && feel.weak > .42 && now - lastBuzz > 280) {
		lastBuzz = now;
		navigator.vibrate(16);
	}
	let rumbled = false;
	if (now - lastPlay > 80 || edge) {
		lastPlay = now;
		const pads = navigator.getGamepads?.() ?? [];
		for (const pad of pads) {
			if (!pad) continue;
			const act = actuatorOf(pad);
			if (!act) continue;
			rumbled = true;
			act.playEffect("dual-rumble", {
				duration: 110,
				strongMagnitude: feel.strong,
				weakMagnitude: feel.weak
			}).catch(() => {});
		}
	}
	hapticBus.sink = driveGrip(feel, now, edge) ? "grip" : rumbled ? "rumble" : canVibrate && (edge || feel.weak > .42) ? "vibrate" : "none";
}
function silenceHaptics() {
	gripHot = false;
	if (typeof navigator === "undefined") return;
	navigator.vibrate?.(0);
	const pads = navigator.getGamepads?.() ?? [];
	for (const pad of pads) {
		if (!pad) continue;
		resetActuator(pad);
	}
	for (const entry of xrPads) resetActuator(entry.pad);
	hapticBus.sink = "idle";
}
var STEP = 1 / 60;
function Microscope() {
	const ref = (0, import_react.useRef)(null);
	const scopeRef = (0, import_react.useRef)(null);
	const orbiting = (0, import_react.useRef)(false);
	const lastPointer = (0, import_react.useRef)({
		x: 0,
		y: 0
	});
	(0, import_react.useEffect)(() => {
		const canvas = ref.current;
		if (!canvas) return;
		const scope = createScope(canvas);
		scopeRef.current = scope;
		let raf = 0;
		let last = performance.now();
		let acc = 0;
		let published = 0;
		let wasArmed = false;
		const advance = (dt, now) => {
			const state = useBench.getState();
			if (state.phase === "run") {
				acc += dt;
				let flux = hands.flux;
				hands.flux = false;
				while (acc >= STEP) {
					stepFrame(STEP, flux);
					flux = false;
					acc -= STEP;
				}
			}
			const inspecting = state.phase !== "run";
			scope.render({
				scenario: session.scenario,
				world: session.world,
				x: hands.x,
				y: hands.y,
				angle: state.angle,
				pressure: hands.pressureOverride ?? state.pressure,
				contacting: hands.contacting && !inspecting,
				ir: state.ir,
				inspecting
			});
			const feel = state.phase === "run" ? stepHaptics(hapticMem, session.world, session.scenario, hands.x, hands.y, hands.contacting, hands.pressureOverride ?? state.pressure, dt) : stepHaptics(hapticMem, session.world, session.scenario, hands.x, hands.y, false, 0, dt);
			session.feel = feel;
			if (state.hapticsOn) {
				driveHaptics(feel, dt, true);
				wasArmed = true;
			} else if (wasArmed) {
				silenceHaptics();
				wasArmed = false;
			}
			if (now - published > 120) {
				published = now;
				useBench.getState().publish();
			}
		};
		benchLoop.run = (dt) => advance(dt, performance.now());
		const frame = (now) => {
			if (!benchLoop.xr) {
				const dt = Math.min(.05, (now - last) / 1e3);
				last = now;
				advance(dt, now);
			}
			raf = requestAnimationFrame(frame);
		};
		raf = requestAnimationFrame(frame);
		const onWheel = (event) => {
			if (useBench.getState().phase === "run") return;
			event.preventDefault();
			scope.zoomBy(event.deltaY);
		};
		canvas.addEventListener("wheel", onWheel, { passive: false });
		return () => {
			cancelAnimationFrame(raf);
			canvas.removeEventListener("wheel", onWheel);
			scope.dispose();
			scopeRef.current = null;
		};
	}, []);
	const aim = (event) => {
		const canvas = ref.current;
		const scope = scopeRef.current;
		if (!canvas || !scope) return false;
		const rect = canvas.getBoundingClientRect();
		const hit = scope.pickClient(event.clientX, event.clientY, rect);
		if (!hit) {
			hands.contacting = false;
			hands.inside = false;
			return false;
		}
		const f = session.scenario.frame;
		if (!(hit.x >= f.x && hit.y >= f.y && hit.x <= f.x + f.w && hit.y <= f.y + f.h)) {
			hands.contacting = false;
			hands.inside = false;
			return false;
		}
		hands.x = hit.x;
		hands.y = hit.y;
		hands.inside = true;
		return true;
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
		ref,
		className: "h-full w-full touch-none",
		"aria-label": "Microscope view of the board. Drag the iron. Hold to apply heat. After inspect, drag to orbit.",
		onPointerDown: (event) => {
			event.currentTarget.setPointerCapture(event.pointerId);
			lastPointer.current = {
				x: event.clientX,
				y: event.clientY
			};
			if (useBench.getState().phase !== "run") {
				orbiting.current = true;
				return;
			}
			orbiting.current = false;
			if (aim(event)) hands.contacting = true;
		},
		onPointerMove: (event) => {
			if (orbiting.current && useBench.getState().phase !== "run") {
				const dx = event.clientX - lastPointer.current.x;
				const dy = event.clientY - lastPointer.current.y;
				lastPointer.current = {
					x: event.clientX,
					y: event.clientY
				};
				scopeRef.current?.orbit(dx, dy);
				return;
			}
			aim(event);
			if (event.buttons === 0) hands.contacting = false;
		},
		onPointerUp: () => {
			orbiting.current = false;
			hands.contacting = false;
		},
		onPointerCancel: () => {
			orbiting.current = false;
			hands.contacting = false;
		}
	});
}
function pressureWord(value) {
	if (value < .34) return "Light";
	if (value < .55) return "Firm";
	return "Heavy";
}
function padStatus(def) {
	const rt = useBench.getState().snap.pads.find((p) => p.id === def.id);
	if (!rt) return "Open";
	if (rt.bridged) return "Bridge";
	if (rt.lift > .55) return "Lifted";
	if (def.wire && rt.wireCaptured) return "Captured";
	if (rt.wetting > .62 && rt.solderMg >= def.volLo && rt.lift < .25) return "Wet";
	if (rt.temp > 190) return "Hot";
	return "Open";
}
function statusClass(word) {
	if (word === "Wet" || word === "Captured") return "text-ok";
	if (word === "Bridge" || word === "Lifted") return "text-danger";
	if (word === "Hot") return "text-warn";
	return "text-faint";
}
function Bench() {
	const scenarioId = useBench((s) => s.scenarioId);
	const phase = useBench((s) => s.phase);
	const coach = useBench((s) => s.coach);
	const snap = useBench((s) => s.snap);
	const tipSet = useBench((s) => s.tipSet);
	const angle = useBench((s) => s.angle);
	const pressure = useBench((s) => s.pressure);
	const preheat = useBench((s) => s.preheat);
	const ir = useBench((s) => s.ir);
	const result = useBench((s) => s.result);
	const records = useBench((s) => s.records);
	const scenario = SCENARIOS.find((item) => item.id === scenarioId) ?? SCENARIOS[0];
	const active = scenario.pads.find((p) => p.id === snap.activeId) ?? scenario.pads[0];
	const activeRt = snap.pads.find((p) => p.id === active.id);
	(0, import_react.useEffect)(() => {
		try {
			const raw = localStorage.getItem(RECORD_KEY);
			if (!raw) return;
			const parsed = JSON.parse(raw);
			if (parsed && typeof parsed === "object") useBench.getState().setRecords(parsed);
		} catch {}
	}, []);
	(0, import_react.useEffect)(() => {
		const down = (event) => {
			const tag = event.target?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA") return;
			if (event.code === "Space") {
				event.preventDefault();
				if (useBench.getState().phase === "run") hands.feeding = true;
			} else if (event.key === "f" || event.key === "F") hands.flux = true;
			else if (event.key === "i" || event.key === "I") useBench.getState().toggleIr();
			else if (event.key === "Enter") useBench.getState().inspect();
		};
		const up = (event) => {
			if (event.code === "Space") hands.feeding = false;
		};
		window.addEventListener("keydown", down);
		window.addEventListener("keyup", up);
		window.__padline = {
			load: (id) => useBench.getState().load(id),
			spec: () => useBench.getState().applySpec(),
			inspect: () => useBench.getState().inspect(),
			flux: () => {
				hands.flux = true;
			},
			move: (x, y) => {
				hands.x = x;
				hands.y = y;
				hands.inside = true;
			},
			setContact: (value) => {
				hands.contacting = value;
			},
			setFeed: (value) => {
				hands.feeding = value;
			},
			read: () => ({
				score: useBench.getState().result?.score ?? null,
				letter: useBench.getState().result?.letter ?? null,
				passed: useBench.getState().result?.passed ?? null,
				phase: useBench.getState().phase,
				snap: useBench.getState().snap,
				coach: useBench.getState().coach.text
			})
		};
		return () => {
			window.removeEventListener("keydown", down);
			window.removeEventListener("keyup", up);
		};
	}, []);
	const record = records[scenario.id];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex min-h-dvh flex-col bg-bg text-fg md:h-dvh md:overflow-hidden",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
			className: "flex items-end justify-between gap-4 border-b border-line px-4 py-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "text-lg font-medium tracking-tight",
				children: "Padline"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-sm text-muted",
				children: "Microscope rework trainer"
			})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "text-right",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm font-medium",
					children: scenario.title
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "font-mono text-sm tabular-nums text-muted",
					children: record ? `Best ${record.best} · ${record.attempts} attempts` : "No attempts yet"
				})]
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-1 gap-3 p-3 md:min-h-0 md:flex-1 md:grid-cols-[240px_minmax(0,1fr)_300px]",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
					className: "order-2 flex flex-col gap-3 md:order-1 md:min-h-0 md:overflow-y-auto",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex gap-2 overflow-x-auto md:flex-col md:overflow-visible",
						children: SCENARIOS.map((item) => {
							const best = records[item.id]?.best;
							const on = item.id === scenario.id;
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								"aria-pressed": on,
								onClick: () => useBench.getState().load(item.id),
								className: `flex min-h-11 shrink-0 items-center gap-3 rounded-sm px-3 py-2 text-left md:w-full ${on ? "bg-subtle text-fg" : "text-muted"}`,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono text-sm",
										children: item.index
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "min-w-0 flex-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "block text-sm font-medium",
											children: item.title
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "block text-xs text-faint",
											children: item.kicker
										})]
									}),
									typeof best === "number" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono text-sm tabular-nums",
										children: best
									}) : null
								]
							}, item.id);
						})
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl bg-elevated p-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs font-medium tracking-wide text-faint",
								children: scenario.kicker
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "mt-1 text-base font-medium",
								children: scenario.title
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-2 text-sm text-muted",
								children: scenario.brief
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-3 text-sm",
								children: scenario.goal
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-2 font-mono text-xs text-faint",
								children: scenario.spec
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => useBench.getState().applySpec(),
								className: "mt-3 min-h-11 w-full rounded-sm border border-line bg-subtle px-3 text-sm font-medium",
								children: "Load card spec"
							})
						]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "order-1 flex flex-col gap-3 md:order-2 md:h-full md:min-h-0",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "relative h-96 overflow-hidden rounded-xl border border-line bg-scope md:h-auto md:min-h-0 md:flex-1",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Microscope, {}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "pointer-events-none absolute left-3 top-3 font-mono text-xs text-muted",
									children: ["10× · ", scenario.spanNote]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "pointer-events-none absolute bottom-3 right-3 font-mono text-xs tabular-nums text-muted",
									children: [
										"t ",
										snap.time.toFixed(1),
										"s"
									]
								}),
								phase !== "run" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "pointer-events-none absolute bottom-3 left-3 max-w-[16rem] font-mono text-xs text-muted",
									children: "Drag to turn the joint. Scroll to magnify."
								}) : null
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: `coach-swap rounded-lg border border-line bg-elevated px-3 py-2 text-sm ${coach.level === "danger" ? "text-danger" : coach.level === "warn" ? "text-warn" : coach.level === "good" ? "text-ok" : "text-fg"}`,
							children: coach.text
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(HoldButton, {
									label: "Feed solder",
									disabled: phase !== "run",
									onHold: (down) => {
										hands.feeding = down && useBench.getState().phase === "run";
									}
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: phase !== "run",
									onClick: () => {
										hands.flux = true;
									},
									className: "min-h-11 rounded-sm border border-line bg-subtle px-4 text-sm font-medium disabled:opacity-40",
									children: "Flux"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									"aria-pressed": ir,
									onClick: () => useBench.getState().toggleIr(),
									className: `min-h-11 rounded-sm border border-line px-4 text-sm font-medium ${ir ? "bg-accent text-accent-fg" : "bg-subtle"}`,
									children: ir ? "IR on" : "IR view"
								}),
								phase === "run" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => useBench.getState().inspect(),
									className: "min-h-11 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg",
									children: "Inspect joint"
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => useBench.getState().load(scenario.id),
									className: "min-h-11 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg",
									children: "Run again"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => useBench.getState().load(scenario.id),
									className: "min-h-11 rounded-sm px-3 text-sm text-muted",
									children: "Reset"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "hidden text-xs text-faint md:block",
							children: "Drag to aim. Hold on the board to heat. Space feeds, F fluxes, I toggles IR, Enter inspects."
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("aside", {
					className: "order-3 flex flex-col gap-3 md:min-h-0 md:overflow-y-auto",
					children: phase === "debrief" && result ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Debrief, {}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl bg-elevated p-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
										className: "text-sm font-medium",
										children: "Iron"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "font-mono text-sm tabular-nums text-muted",
										children: [Math.round(snap.tipC), "°C"]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Slider, {
									label: "Tip setpoint",
									min: 250,
									max: 420,
									step: 5,
									value: tipSet,
									unit: "°C",
									onChange: (n) => useBench.getState().setTip(n)
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-3 flex items-center gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AngleMark, { deg: angle }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "min-w-0 flex-1",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Slider, {
											label: "Face angle",
											min: 20,
											max: 75,
											step: 1,
											value: angle,
											unit: "°",
											onChange: (n) => useBench.getState().setAngle(n)
										})
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Slider, {
									label: "Pressure",
									min: .1,
									max: .9,
									step: .01,
									value: pressure,
									display: `${pressureWord(pressure)} ${Math.round(pressure * 100)}%`,
									onChange: (n) => useBench.getState().setPressure(n)
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Slider, {
									label: "Plane preheat",
									min: 25,
									max: 140,
									step: 5,
									value: preheat,
									unit: "°C",
									onChange: (n) => useBench.getState().setPreheat(n)
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl bg-elevated p-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "text-sm font-medium",
									children: "Thermal RC"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 font-mono text-xs text-faint",
									children: "SAC305 liquidus 217°C · tip, pad, plane, die"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-3 flex flex-col gap-2",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Rail, {
											label: "Tip",
											value: snap.tipC
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Rail, {
											label: "Pad",
											value: activeRt?.temp ?? 25,
											mark: 217
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Rail, {
											label: "Plane",
											value: snap.planeC
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Rail, {
											label: scenario.dieName,
											value: snap.dieC,
											mark: scenario.dieK >= .05 ? scenario.dieLimit : void 0
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-3 font-mono text-xs tabular-nums text-muted",
									children: [
										active.name,
										" · eq ",
										Math.round(activeRt?.eq ?? 25),
										"°C · sens",
										" ",
										(activeRt?.sens ?? 0).toFixed(2),
										" °/° · flux ",
										Math.round((activeRt?.flux ?? 0) * 100),
										"%"
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
									className: "mt-3 flex flex-col gap-1",
									children: scenario.pads.filter((p) => p.target).map((p) => {
										const word = padStatus(p);
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
											className: "flex items-center justify-between text-sm",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-muted",
												children: p.name
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `font-mono text-xs ${statusClass(word)}`,
												children: word
											})]
										}, p.id);
									})
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(HapticPanel, {})
					] })
				})
			]
		})]
	});
}
function HapticPanel() {
	const armed = useBench((s) => s.hapticsOn);
	const feel = useBench((s) => s.feel);
	const [note, setNote] = (0, import_react.useState)("Arm the bus, then hold the iron on a pad. The grip bar is what a headset motor plays.");
	const [linked, setLinked] = (0, import_react.useState)(false);
	const sink = !armed ? "Disarmed" : hapticBus.sink === "grip" ? "Headset grip" : hapticBus.sink === "rumble" ? "Dual-rumble controller" : hapticBus.sink === "vibrate" ? "Device vibration" : "No actuator on this device";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-xl bg-elevated p-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "text-sm font-medium",
					children: "Haptic bus"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "font-mono text-xs text-faint",
					children: sink
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-sm text-muted",
				children: feel.label
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 flex flex-col gap-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Channel, {
						label: "Strong",
						hint: "Force and shocks",
						value: feel.strong
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Channel, {
						label: "Weak",
						hint: "Pad heat",
						value: feel.weak
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Channel, {
						label: "Grip",
						hint: "Headset motor",
						value: gripIntensity(feel)
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 flex flex-wrap gap-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						"aria-pressed": armed,
						onClick: () => useBench.getState().toggleHaptics(),
						className: `min-h-11 rounded-sm px-3 text-sm font-medium ${armed ? "bg-accent text-accent-fg" : "border border-line bg-subtle"}`,
						children: armed ? "Haptics armed" : "Arm haptics"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => {
							if (!useBench.getState().hapticsOn) useBench.getState().toggleHaptics();
							testPulse(hapticMem);
						},
						className: "min-h-11 rounded-sm border border-line bg-subtle px-3 text-sm font-medium",
						children: "Pulse"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						"aria-pressed": linked,
						onClick: () => {
							const canvas = document.querySelector("canvas");
							if (!(canvas instanceof HTMLCanvasElement)) return;
							if (!useBench.getState().hapticsOn) useBench.getState().toggleHaptics();
							toggleHeadset(canvas).then((msg) => {
								setNote(msg);
								setLinked(msg.startsWith("Linked"));
							});
						},
						className: `min-h-11 rounded-sm px-3 text-sm font-medium ${linked ? "bg-accent text-accent-fg" : "border border-line bg-subtle"}`,
						children: linked ? "Unlink headset" : "Headset"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-xs text-faint",
				children: note
			})
		]
	});
}
function Channel({ label, hint, value }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex items-center justify-between text-xs text-muted",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: label }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "text-faint",
			children: hint
		})]
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "mt-1 h-1 rounded-full bg-subtle",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "h-1 rounded-full bg-accent",
			style: { width: `${Math.round(value * 100)}%` }
		})
	})] });
}
function Slider({ label, min, max, step, value, unit, display, onChange }) {
	const id = label.replace(/\s+/g, "-").toLowerCase();
	const shown = display ?? `${Math.round(value)}${unit ?? ""}`;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		htmlFor: id,
		className: "mt-3 block",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "flex items-center justify-between text-sm text-muted",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: label }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "font-mono tabular-nums text-fg",
				children: shown
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			id,
			type: "range",
			min,
			max,
			step,
			value,
			onChange: (event) => onChange(Number(event.target.value)),
			className: "mt-1 w-full"
		})]
	});
}
function HoldButton({ label, disabled, onHold }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		disabled,
		onPointerDown: (event) => {
			event.currentTarget.setPointerCapture(event.pointerId);
			onHold(true);
		},
		onPointerUp: () => onHold(false),
		onPointerCancel: () => onHold(false),
		onPointerLeave: (event) => {
			if (event.buttons === 0) onHold(false);
		},
		className: "min-h-11 rounded-sm border border-line bg-subtle px-4 text-sm font-medium disabled:opacity-40",
		children: label
	});
}
function AngleMark({ deg }) {
	const rad = deg * Math.PI / 180;
	const x2 = 28 - Math.cos(rad) * 24;
	const y2 = 32 - Math.sin(rad) * 24;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 48 36",
		className: "h-11 w-12 shrink-0",
		"aria-hidden": "true",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
			x1: "2",
			y1: "32",
			x2: "46",
			y2: "32",
			className: "stroke-line",
			strokeWidth: "1.5"
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
			x1: "28",
			y1: "32",
			x2,
			y2,
			className: "stroke-fg",
			strokeWidth: "1.75"
		})]
	});
}
function Rail({ label, value, mark }) {
	const pct = Math.max(0, Math.min(100, (value - 25) / 375 * 100));
	const markPct = mark ? Math.max(0, Math.min(100, (mark - 25) / 375 * 100)) : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "grid grid-cols-[4.5rem_1fr_3rem] items-center gap-2",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "text-sm text-muted",
				children: label
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "relative h-1 rounded-full bg-subtle",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "absolute inset-y-0 left-0 rounded-full bg-accent",
					style: { width: `${pct}%` }
				}), markPct !== null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "absolute top-[-3px] h-2.5 w-px bg-warn",
					style: { left: `${markPct}%` }
				}) : null]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "text-right font-mono text-sm tabular-nums",
				children: Math.round(value)
			})
		]
	});
}
function Debrief() {
	const result = useBench((s) => s.result);
	const scenarioId = useBench((s) => s.scenarioId);
	if (!result) return null;
	const scenario = SCENARIOS.find((item) => item.id === scenarioId) ?? SCENARIOS[0];
	const next = SCENARIOS[(SCENARIOS.findIndex((item) => item.id === scenario.id) + 1) % SCENARIOS.length];
	const trace = decimate(session.traces);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-xl bg-elevated p-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-xs font-medium tracking-wide text-faint",
				children: "Inspection"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-1 flex items-baseline gap-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "font-mono text-3xl font-medium tabular-nums tracking-tight",
						children: result.score
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-lg text-muted",
						children: result.letter
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: `text-sm ${result.passed ? "text-ok" : "text-danger"}`,
						children: result.passed ? "Pass" : "Below 75"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-sm font-medium",
				children: result.primary.title
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1 text-sm text-muted",
				children: result.primary.drill
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-4 flex flex-col gap-2",
				children: result.metrics.map((metric) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MetricRow, { metric }, metric.id))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
				className: "mt-4 text-sm font-medium",
				children: "Thermal trace"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trace, { samples: trace }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-1 text-xs text-faint",
				children: [
					"Pad, plane, and ",
					scenario.dieName.toLowerCase(),
					" over the attempt."
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
				className: "mt-4 text-sm font-medium",
				children: "Pad spectrum"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Spectrum, { bins: result.spectrum }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-xs text-muted",
				children: result.note
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-4 flex flex-col gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => useBench.getState().load(scenario.id),
					className: "min-h-11 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg",
					children: "Run again"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => useBench.getState().load(next.id),
					className: "min-h-11 rounded-sm border border-line px-4 text-sm font-medium",
					children: ["Next board · ", next.title]
				})]
			})
		]
	});
}
function MetricRow({ metric }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex items-center justify-between text-xs text-muted",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: metric.label }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "font-mono tabular-nums text-fg",
			children: Math.round(metric.value * 100)
		})]
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "mt-1 h-1 rounded-full bg-subtle",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "h-1 rounded-full bg-accent",
			style: { width: `${Math.round(metric.value * 100)}%` }
		})
	})] });
}
function decimate(samples) {
	if (samples.length <= 120) return samples;
	const step = Math.ceil(samples.length / 120);
	const out = [];
	for (let i = 0; i < samples.length; i += step) out.push(samples[i]);
	return out;
}
function Trace({ samples }) {
	if (samples.length < 2) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
		className: "mt-2 text-xs text-faint",
		children: "No curve yet. Heat a pad before you inspect."
	});
	const mapY = (value) => 38 - (value - 25) / 375 * 34;
	const line = (pick) => samples.map((sample, index) => `${index / (samples.length - 1) * 100},${mapY(pick(sample))}`).join(" ");
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 100 40",
		className: "mt-2 h-16 w-full",
		role: "img",
		"aria-label": "Temperature trace",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("polyline", {
				fill: "none",
				points: line((s) => s.planeC),
				className: "stroke-faint",
				strokeWidth: "0.8"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("polyline", {
				fill: "none",
				points: line((s) => s.dieC),
				className: "stroke-danger",
				strokeWidth: "0.8"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("polyline", {
				fill: "none",
				points: line((s) => s.padC),
				className: "stroke-fg",
				strokeWidth: "1.1"
			})
		]
	});
}
function Spectrum({ bins }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "mt-2 flex h-10 items-end gap-1",
		"aria-hidden": "true",
		children: bins.map((bin, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "flex-1 rounded-sm bg-accent",
			style: { height: `${Math.max(8, bin * 100)}%` }
		}, index))
	});
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bench, {});
}
//#endregion
export { Home as component };
