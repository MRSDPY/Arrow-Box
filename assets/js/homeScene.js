// Animated backgrounds for Arrow Box Puzzle.
//
//   SkyShader.create(canvas) -> { start(), stop(), setCalm(0..1) }
//     WebGL fragment shader behind every screen: sky gradient, flowing silk ribbons,
//     a drifting polka-dot fabric print and soft light rays. `calm` = 1 tones it down for
//     gameplay. Falls back silently (CSS background stays) when WebGL is unavailable.
//
//   HomeProps.create(canvas) -> { start(), stop() }
//     2D layer for the home screen: yarn balls, sewing buttons and spools drifting up at
//     different depths, plus a thread that keeps getting "sewn" across the screen.
(function (global) {
  'use strict';

  const VERT = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
      gl_Position = vec4(aPos, 0.0, 1.0);
    }`;

  const FRAG = `
    precision mediump float;
    uniform vec2 uRes;
    uniform float uTime;
    uniform float uCalm;
    varying vec2 vUv;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    vec3 sky(float y) {
      vec3 a = vec3(0.235, 0.580, 1.000);
      vec3 b = vec3(0.470, 0.760, 1.000);
      vec3 c = vec3(0.760, 0.905, 1.000);
      return y < 0.5 ? mix(a, b, y * 2.0) : mix(b, c, (y - 0.5) * 2.0);
    }

    void main() {
      vec2 uv = vUv;
      float t = uTime * mix(1.0, 0.25, uCalm);
      float asp = uRes.x / uRes.y;
      vec2 p = vec2(uv.x * asp, uv.y);
      vec3 col = sky(uv.y);

      // light rays fanning down from the top
      float ang = atan(p.x - asp * 0.5, p.y + 0.35);
      float rays = 0.5 + 0.5 * sin(ang * 16.0 + t * 0.35);
      rays *= 0.5 + 0.5 * sin(ang * 7.0 - t * 0.22);
      col += vec3(1.0, 0.97, 0.86) * rays * 0.07 * (1.0 - uv.y) * (1.0 - uCalm * 0.7);

      // flowing silk ribbons
      for (int i = 0; i < 4; i++) {
        float fi = float(i);
        float yc = 0.16 + fi * 0.24
                 + 0.055 * sin(p.x * 2.1 + t * 0.32 + fi * 1.7)
                 + 0.025 * sin(p.x * 5.3 - t * 0.47 + fi * 2.3);
        float w = 0.045 + 0.018 * sin(t * 0.27 + fi * 1.3);
        float d = abs(p.y - yc);
        float band = 1.0 - smoothstep(0.0, w, d);
        float edge = 1.0 - smoothstep(0.0, w * 0.18, abs(d - w * 0.65));
        float shimmer = 0.6 + 0.4 * sin(p.x * 9.0 - t * 1.1 + fi);
        col += vec3(1.0) * (band * 0.055 + edge * 0.05 * shimmer) * (1.0 - uCalm * 0.8);
      }

      // drifting polka-dot fabric print
      vec2 g = p * 9.0 + vec2(t * 0.12, -t * 0.22);
      vec2 cell = fract(g) - 0.5;
      vec2 id = floor(g);
      float rnd = hash(id);
      // gameplay (uCalm -> 1): dots stay as a faint fabric print, no pulsing, so the board keeps the eye
      float r = 0.075 + 0.045 * sin(t * 1.4 + rnd * 6.2831) * (1.0 - uCalm * 0.85);
      float dotm = 1.0 - smoothstep(r - 0.035, r, length(cell));
      col += vec3(1.0) * dotm * 0.11 * (0.45 + rnd * 0.55) * (1.0 - uCalm * 0.72);

      // soft glow + vignette
      col += vec3(1.0, 0.96, 0.85) * 0.08 * (1.0 - smoothstep(0.0, 0.55, length(uv - vec2(0.5, 0.42))));
      float v = smoothstep(1.25, 0.35, length((uv - 0.5) * vec2(1.0, 1.15)));
      col *= mix(0.84, 1.0, v);
      gl_FragColor = vec4(col, 1.0);
    }`;

  // Cached CSS size of a canvas. Reading getBoundingClientRect() inside rAF forces a synchronous
  // layout every frame whenever the DOM changed (screen switches, wipe label...) and stutters.
  function watchSize(canvas) {
    const box = { w: 0, h: 0, read() { const r = canvas.getBoundingClientRect(); box.w = r.width; box.h = r.height; } };
    box.read();
    if (global.ResizeObserver) {
      new ResizeObserver((es) => {
        const c = es[0] && es[0].contentRect;
        if (c) { box.w = c.width; box.h = c.height; }
      }).observe(canvas);
    } else {
      global.addEventListener('resize', box.read);
      global.addEventListener('orientationchange', box.read);
    }
    return box;
  }
  // touch devices (often 90/120 Hz): these decorative layers never need more than 60 fps
  const FPS_CAP = !!(global.matchMedia && global.matchMedia('(pointer: coarse)').matches);
  // low quality tier (weak phones in the store app only, see quality.js; portals are never low)
  const lowQ = () => !!(global.Quality && global.Quality.low);

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('SkyShader:', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  const SkyShader = {
    create(canvas) {
      const noop = { start() {}, stop() {}, setCalm() {}, ok: false };
      let gl = null;
      try {
        gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'low-power' });
      } catch (_) {}
      if (!gl) return noop;
      const vs = compile(gl, gl.VERTEX_SHADER, VERT);
      const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
      if (!vs || !fs) return noop;
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return noop;
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const uRes = gl.getUniformLocation(prog, 'uRes');
      const uTime = gl.getUniformLocation(prog, 'uTime');
      const uCalm = gl.getUniformLocation(prog, 'uCalm');

      let raf = 0, calm = 0, calmTarget = 0, last = 0, acc = 0;
      const t0 = performance.now();
      // render at half resolution; the image is soft anyway (low tier: about a third)
      const scaleNow = () => (lowQ() ? 0.35 : 0.5);

      const size = watchSize(canvas);
      function resize() {
        const scale = scaleNow();
        const w = Math.max(1, Math.round(size.w * scale)), h = Math.max(1, Math.round(size.h * scale));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          gl.viewport(0, 0, w, h);
        }
      }
      function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.1, (now - (last || now)) / 1000);
        last = now;
        calm += (calmTarget - calm) * Math.min(1, dt * 3);
        // gameplay: 30 fps is plenty for a slow background (phones: 15; the calm sky moves at quarter speed)
        acc += dt;
        if (calm > 0.5 && acc < (FPS_CAP ? 1 / 15 : 1 / 30)) return;
        // low tier: home / map sky at 30 fps (it moves slowly)
        if (FPS_CAP && acc < (lowQ() ? 1 / 30 : 1 / 60) - 0.002) return;
        acc = 0;
        resize();
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, (now - t0) / 1000);
        gl.uniform1f(uCalm, calm);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      canvas.classList.add('on');
      return {
        ok: true,
        start() { if (!raf) raf = requestAnimationFrame(frame); },
        stop() { cancelAnimationFrame(raf); raf = 0; },
        setCalm(v) { calmTarget = v; }
      };
    }
  };

  // ------------------------------------------------------------------ home props
  const PALETTE = [
    ['#FF4D6D', '#C41E45', '#FF9AAE'],
    ['#2ED8A3', '#179E74', '#8CF2D0'],
    ['#FFC531', '#C98F00', '#FFE48A'],
    ['#7B4BFF', '#4F24C7', '#B9A0FF'],
    ['#2E9BFF', '#0E66C2', '#8CC8FF'],
    ['#FF8A2B', '#CC5B00', '#FFC08A']
  ];

  function rand(a, b) { return a + Math.random() * (b - a); }

  function drawYarn(ctx, s, c) {
    ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(-s * 0.35, -s * 0.35, s * 0.1, 0, 0, s);
    g.addColorStop(0, c[2]); g.addColorStop(0.6, c[0]); g.addColorStop(1, c[1]);
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = c[1]; ctx.lineWidth = Math.max(1, s * 0.09); ctx.globalAlpha *= 0.7;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.ellipse(i * s * 0.32, 0, s * 0.35, s * 1.1, 0.5, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    // loose tail
    ctx.beginPath(); ctx.moveTo(s * 0.7, s * 0.6);
    ctx.quadraticCurveTo(s * 1.4, s * 0.9, s * 1.2, s * 1.6);
    ctx.strokeStyle = c[0]; ctx.lineWidth = Math.max(1.2, s * 0.12); ctx.lineCap = 'round'; ctx.stroke();
  }

  function drawButton(ctx, s, c) {
    ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2);
    ctx.fillStyle = c[1]; ctx.fill();
    ctx.beginPath(); ctx.arc(0, -s * 0.06, s * 0.92, 0, Math.PI * 2);
    ctx.fillStyle = c[0]; ctx.fill();
    ctx.beginPath(); ctx.arc(0, -s * 0.06, s * 0.62, 0, Math.PI * 2);
    ctx.strokeStyle = c[1]; ctx.lineWidth = s * 0.08; ctx.stroke();
    const h = s * 0.22;
    ctx.fillStyle = c[1];
    for (const [hx, hy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath(); ctx.arc(hx * h, hy * h - s * 0.06, s * 0.12, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.ellipse(-s * 0.35, -s * 0.45, s * 0.3, s * 0.14, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
  }

  function drawSpool(ctx, s, c) {
    const w = s * 1.1, h = s * 1.5;
    ctx.fillStyle = '#B8763A';
    ctx.beginPath(); ctx.roundRect(-w / 2, h / 2 - s * 0.22, w, s * 0.3, s * 0.12); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2 - s * 0.08, w, s * 0.3, s * 0.12); ctx.fill();
    const g = ctx.createLinearGradient(-w * 0.4, 0, w * 0.4, 0);
    g.addColorStop(0, c[1]); g.addColorStop(0.45, c[2]); g.addColorStop(1, c[1]);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(-w * 0.42, -h / 2 + s * 0.2, w * 0.84, h - s * 0.42, s * 0.18); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = Math.max(1, s * 0.07);
    for (let i = 1; i < 5; i++) {
      const y = -h / 2 + s * 0.2 + (h - s * 0.42) * (i / 5);
      ctx.beginPath(); ctx.moveTo(-w * 0.4, y); ctx.lineTo(w * 0.4, y + s * 0.05); ctx.stroke();
    }
    ctx.fillStyle = '#F6C987';
    ctx.beginPath(); ctx.roundRect(-w / 2, h / 2 - s * 0.3, w, s * 0.22, s * 0.1); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2 - s * 0.16, w, s * 0.22, s * 0.1); ctx.fill();
  }

  const HomeProps = {
    // overlay(ctx, dt, W, H): optional, drawn on top each frame (the ambient glints, see UiFx.ambientInto)
    create(canvas, overlay) {
      const ctx = canvas.getContext('2d');
      let W = 0, H = 0, dpr = 1, raf = 0, last = 0, t = 0;
      const items = [];

      const size = watchSize(canvas);
      let acc = 0;
      function resize() {
        // phones: soft background props at pixel density 1.5 (see frame() for the 30 fps cap)
        dpr = Math.min(lowQ() ? 1 : FPS_CAP ? 1.5 : 2, window.devicePixelRatio || 1);
        if (Math.round(size.w) !== W || Math.round(size.h) !== H || canvas.width !== Math.round(W * dpr)) {
          W = Math.round(size.w); H = Math.round(size.h);
          canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        }
      }
      function spawn(initial) {
        const z = rand(0.35, 1);
        const kinds = ['yarn', 'button', 'spool', 'button', 'yarn'];
        return {
          kind: kinds[Math.floor(Math.random() * kinds.length)],
          c: PALETTE[Math.floor(Math.random() * PALETTE.length)],
          z,
          x: rand(0, W),
          y: initial ? rand(0, H) : H + 60,
          s: rand(10, 22) * (0.5 + z),
          vy: -(10 + 26 * z),
          rot: rand(0, Math.PI * 2),
          vr: rand(-0.6, 0.6),
          sway: rand(0, Math.PI * 2)
        };
      }
      function frame(now) {
        raf = requestAnimationFrame(frame);
        acc += (now - (last || now)) / 1000;
        last = now;
        // phones: the props drift slowly, 30 fps looks the same as 60 and halves the work
        if (FPS_CAP && acc < 1 / 30 - 0.002) return;
        const dt = Math.min(0.05, acc);
        acc = 0;
        t += dt;
        resize();
        if (!items.length) for (let i = 0; i < 16; i++) items.push(spawn(true));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        // a thread being sewn across the screen, with a needle leading it
        const baseY = H * 0.6;
        const yAt = (x) => baseY + Math.sin(x * 0.011 + t * 0.7) * 26 + Math.sin(x * 0.027 - t * 0.4) * 9;
        const head = ((t * 70) % (W + 260)) - 130;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let x = -20; x <= Math.min(W + 20, head); x += 6) {
          if (x === -20) ctx.moveTo(x, yAt(x)); else ctx.lineTo(x, yAt(x));
        }
        ctx.setLineDash([12, 9]);
        ctx.lineDashOffset = -t * 70;
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.setLineDash([]);
        if (head > -40 && head < W + 40) {
          const y = yAt(head), y2 = yAt(head + 4);
          const ang = Math.atan2(y2 - y, 4);
          ctx.translate(head, y);
          ctx.rotate(ang);
          const ng = ctx.createLinearGradient(0, -3, 0, 3);
          ng.addColorStop(0, '#FFFFFF'); ng.addColorStop(1, '#9FB3CC');
          ctx.fillStyle = ng;
          ctx.beginPath();
          ctx.moveTo(34, 0); ctx.lineTo(-4, -3.2); ctx.quadraticCurveTo(-10, 0, -4, 3.2); ctx.closePath();
          ctx.fill();
          ctx.beginPath(); ctx.ellipse(-2, 0, 3.4, 1.4, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(40,70,120,0.6)'; ctx.fill();
        }
        ctx.restore();

        // drifting craft props (far ones first)
        items.sort((a, b) => a.z - b.z);
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          it.y += it.vy * dt;
          it.sway += dt * (0.6 + it.z * 0.4);
          it.rot += it.vr * dt;
          if (it.y < -60) items[i] = spawn(false);
          ctx.save();
          ctx.globalAlpha = 0.35 + it.z * 0.6;
          ctx.translate(it.x + Math.sin(it.sway) * 14 * it.z, it.y);
          ctx.rotate(it.rot);
          if (it.kind === 'yarn') drawYarn(ctx, it.s, it.c);
          else if (it.kind === 'button') drawButton(ctx, it.s * 0.85, it.c);
          else drawSpool(ctx, it.s * 0.9, it.c);
          ctx.restore();
        }
        if (overlay) overlay(ctx, dt, W, H);
      }
      return {
        start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } },
        stop() { cancelAnimationFrame(raf); raf = 0; }
      };
    }
  };

  global.SkyShader = SkyShader;
  global.HomeProps = HomeProps;
})(window);
