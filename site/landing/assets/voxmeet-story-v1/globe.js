(() => {
  const canvas = document.getElementById('webgl-canvas');
  const labelsLayer = document.getElementById('city-labels-layer');
  const hoverRing = document.getElementById('city-hover-ring');
  const { state } = story;
  const cities = [
    { name: 'Harare', lat: -17.83, lon: 31.05, latMs: '42ms', tz: 'Africa/Harare' },
    { name: 'Lagos', lat: 6.52, lon: 3.38, latMs: '48ms', tz: 'Africa/Lagos' },
    { name: 'London', lat: 51.51, lon: -0.13, latMs: '38ms', tz: 'Europe/London' },
    { name: 'New York', lat: 40.71, lon: -74.01, latMs: '54ms', tz: 'America/New_York' },
    { name: 'Mumbai', lat: 19.08, lon: 72.88, latMs: '51ms', tz: 'Asia/Kolkata' },
    { name: 'São Paulo', lat: -23.55, lon: -46.63, latMs: '62ms', tz: 'America/Sao_Paulo' },
    { name: 'Singapore', lat: 1.35, lon: 103.82, latMs: '58ms', tz: 'Asia/Singapore' }
  ]; // Latencies are illustrative.
  let gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) {
    story.useFallback();
    return;
  }

  let frameId = 0;
  let progress = story.progress();
  const startTime = performance.now();

  function resize() {
    if (!gl) return;
    const dpr = Math.min(1.6, devicePixelRatio || 1);
    canvas.width = Math.floor(innerWidth * dpr);
    canvas.height = Math.floor(innerHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  try {
      const vs = `#version 300 es
        in vec3 aPos;
        in float aSize;
        in vec3 aCol;
        uniform mat4 uMVP;
        uniform float uUnweave;
        uniform float uTime;
        out vec3 vCol;
        void main() {
          vec3 p = aPos;
          // Unweave sphere into flowing fibre curtain after 28% scroll
          vec3 curtain = vec3((p.x + sin(p.y * 3.0 + uTime) * 0.25) * 2.2, p.y * 1.6, p.z * 0.35 - 0.8);
          vec3 pos = mix(p, curtain, uUnweave);
          gl_Position = uMVP * vec4(pos, 1.0);
          gl_PointSize = aSize * (1.0 + uUnweave * 0.4);
          // Convert sRGB-like input to linear space + day-night shading
          float light = clamp(0.45 + 0.55 * normalize(aPos).x, 0.25, 1.0);
          vCol = pow(aCol, vec3(2.2)) * light;
        }`;

      const fs = `#version 300 es
        precision highp float;
        in vec3 vCol;
        out vec4 outColor;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float alpha = smoothstep(0.5, 0.05, d);
          // Tone curve back from linear
          vec3 col = pow(vCol, vec3(1.0 / 2.2));
          outColor = vec4(col * alpha, alpha * 0.85);
        }`;

      function compile(type, src) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Globe shader unavailable');
        return s;
      }
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('Globe program unavailable');
      gl.useProgram(prog);

      const N = window.innerWidth < 768 ? 9000 : 18000;
      const posArr = new Float32Array(N * 3);
      const sizeArr = new Float32Array(N);
      const colArr = new Float32Array(N * 3);

      // Fibonacci sphere + 24 meridians + 12 parallels
      for (let i = 0; i < N; i++) {
        const t = i / N;
        const phi = Math.acos(1 - 2 * t);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        posArr[i * 3] = Math.sin(phi) * Math.cos(theta);
        posArr[i * 3 + 1] = Math.cos(phi);
        posArr[i * 3 + 2] = Math.sin(phi) * Math.sin(theta);
        const isRibbon = (i % 19 === 0);
        sizeArr[i] = isRibbon ? 2.6 : 1.5;
        // #79e0ff / #1d5f78 / #f2fbff
        if (isRibbon) {
          colArr[i * 3] = 0.47; colArr[i * 3 + 1] = 0.88; colArr[i * 3 + 2] = 1.0;
        } else {
          colArr[i * 3] = 0.11; colArr[i * 3 + 1] = 0.37; colArr[i * 3 + 2] = 0.47;
        }
      }

      function makeBuf(data, loc, size) {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        const l = gl.getAttribLocation(prog, loc);
        gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0);
      }
      makeBuf(posArr, 'aPos', 3);
      makeBuf(sizeArr, 'aSize', 1);
      makeBuf(colArr, 'aCol', 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

      const uMVP = gl.getUniformLocation(prog, 'uMVP');
      const uUnweave = gl.getUniformLocation(prog, 'uUnweave');
      const uTime = gl.getUniformLocation(prog, 'uTime');

      function latLonToVec(lat, lon) {
        const phi = (90 - lat) * Math.PI / 180;
        const theta = (lon + 180) * Math.PI / 180;
        return [-Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
      }


    const labels = cities.map(city => {
      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'city-label city-button rounded-full border border-[#79e0ff]/40 bg-[#08090d]/85 px-2 py-0.5 text-[10px] font-semibold text-[#f2fbff] whitespace-nowrap';
      label.textContent = city.name;
      label.hidden = true;
      label.addEventListener('click', () => story.showCity(city));
      label.addEventListener('pointerenter', () => {
        hoverRing.style.left = label.style.left;
        hoverRing.style.top = label.style.top;
        hoverRing.style.width = '34px';
        hoverRing.style.height = '34px';
        hoverRing.style.opacity = '1';
      });
      label.addEventListener('pointerleave', () => { hoverRing.style.opacity = '0'; });
      labelsLayer.append(label);
      return { city, label, position: latLonToVec(city.lat, city.lon) };
    });

    function render(now) {
      frameId = 0;
      if (!gl || document.hidden) return;
      const t = (now - startTime) / 1000;
      const target = story.progress();
      progress = state.reducedMotion ? 0 : progress + (target - progress) * 0.1;
      const p = progress;
      story.update(p);
        // Render WebGL
        gl.clearColor(0.031, 0.035, 0.051, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        const aspect = canvas.width / canvas.height;
        const rotY = (state.reducedMotion ? 0.4 : t * (Math.PI * 2 / 40)) + state.mouseX * 0.07;
        const rotX = state.mouseY * 0.07;
        const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
        const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
        const scale = (window.innerWidth < 768 ? 0.52 : 0.68) * (1 + Math.min(0.6, p * 2));
        const offX = window.innerWidth < 768 ? 0 : (p < 0.25 ? 0.35 : 0);
        const offY = window.innerWidth < 768 && p < 0.25 ? 0.32 : 0;

        // Simple ortho-perspective MVP
        const mvp = new Float32Array([
          cosY * scale / aspect, sinY * sinX * scale, sinY * cosX * 0.2, 0,
          0, cosX * scale, -sinX * 0.2, 0,
          -sinY * scale / aspect, cosY * sinX * scale, cosY * cosX * 0.2, 0,
          offX, offY, 0, 1
        ]);
        gl.uniformMatrix4fv(uMVP, false, mvp);
        const unweave = Math.min(1, Math.max(0, (p - 0.22) / 0.16));
        gl.uniform1f(uUnweave, unweave);
        gl.uniform1f(uTime, t);
        gl.drawArrays(gl.POINTS, 0, N);


      const isMobile = innerWidth < 768;
      labels.forEach(({ city, label, position: v }, index) => {
        const x = v[0] * mvp[0] + v[1] * mvp[4] + v[2] * mvp[8] + mvp[12];
        const y = v[0] * mvp[1] + v[1] * mvp[5] + v[2] * mvp[9] + mvp[13];
        const z = v[0] * mvp[2] + v[1] * mvp[6] + v[2] * mvp[10];
        const shown = p < 0.20 && z > -0.05 && (!isMobile || index < 2);
        label.hidden = !shown;
        if (shown) {
          label.style.left = ((x * 0.5 + 0.5) * innerWidth) + 'px';
          label.style.top = ((-y * 0.5 + 0.5) * innerHeight) + 'px';
          const text = p >= 0.08 ? city.name + ' · ' + city.latMs + ' (example)' : city.name;
          if (label.textContent !== text) label.textContent = text;
        }
      });
      if (!state.reducedMotion) schedule();
    }

    function schedule() {
      if (!frameId && gl && !document.hidden) frameId = requestAnimationFrame(render);
    }

    window.addEventListener('pointermove', event => {
      if (state.reducedMotion) return;
      state.mouseX = (event.clientX / innerWidth - 0.5) * 2;
      state.mouseY = (event.clientY / innerHeight - 0.5) * 2;
    }, { passive: true });
    window.addEventListener('resize', () => { resize(); schedule(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      } else {
        schedule();
      }
    });
    story.motion.addEventListener('change', () => {
      state.mouseX = 0;
      state.mouseY = 0;
      schedule();
    });
    canvas.addEventListener('webglcontextlost', () => {
      cancelAnimationFrame(frameId);
      gl = null;
      labelsLayer.replaceChildren();
      story.useFallback();
    });
    resize();
    schedule();
  } catch {
    labelsLayer.replaceChildren();
    story.useFallback();
  }
})();
