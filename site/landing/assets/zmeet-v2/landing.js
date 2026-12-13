
    (function () {
      const assetBase = new URL(".", document.currentScript.src);
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // 1. Scroll progress, hero parallax & floating navbar transition
      const progressEl = document.getElementById('scroll-progress');
      const siteHeader = document.getElementById('site-header');
      const siteNav = document.getElementById('site-nav');
      const heroParallax = document.getElementById('hero-parallax-wrap');
      let hasUserScrolled = false;

      function onScroll() {
        const scrollTop = window.scrollY || document.documentElement.scrollTop;
        if (scrollTop > 10) {
          hasUserScrolled = true;
        }
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        if (progressEl && docHeight > 0) {
          progressEl.style.transform = 'scaleX(' + Math.min(1, Math.max(0, scrollTop / docHeight)) + ')';
        }
        if (siteHeader && siteNav) {
          if (scrollTop > 32) {
            siteNav.classList.add('bg-surface/90', 'shadow-2xl', 'border-outline');
            siteNav.classList.remove('bg-surface/65', 'border-outline-subtle');
          } else {
            siteNav.classList.remove('bg-surface/90', 'shadow-2xl', 'border-outline');
            siteNav.classList.add('bg-surface/65', 'border-outline-subtle');
          }
        }
        if (heroParallax && !reducedMotion) {
          const factor = Math.min(1, Math.max(0, scrollTop / 680));
          const translateY = (factor * 26).toFixed(2);
          const scale = (1 - factor * 0.03).toFixed(4);
          heroParallax.style.transform = 'translate3d(0, ' + translateY + 'px, 0) scale(' + scale + ')';
        }
      }
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();

      // 2. Mobile menu toggle + Escape support
      const mobileBtn = document.getElementById('mobile-menu-btn');
      const mobilePanel = document.getElementById('mobile-menu-panel');
      const mobileIcon = document.getElementById('mobile-menu-icon');

      function setMobileMenu(open) {
        if (!mobileBtn || !mobilePanel || !mobileIcon) return;
        mobilePanel.hidden = !open;
        mobileBtn.setAttribute('aria-expanded', String(open));
        mobileBtn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
        mobileIcon.textContent = open ? 'close' : 'menu';
      }

      if (mobileBtn) {
        mobileBtn.addEventListener('click', function () {
          const isOpen = mobileBtn.getAttribute('aria-expanded') === 'true';
          setMobileMenu(!isOpen);
        });
      }

      document.querySelectorAll('.mobile-nav-link').forEach(function (link) {
        link.addEventListener('click', function () { setMobileMenu(false); });
      });

      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && mobileBtn.getAttribute('aria-expanded') === 'true') {
          setMobileMenu(false);
          mobileBtn.focus();
        }
      });
      document.addEventListener('pointerdown', function (event) {
        if (!mobilePanel.hidden && !event.target.closest('#site-header')) setMobileMenu(false);
      });
      window.matchMedia('(min-width: 1180px)').addEventListener('change', event => {
        if (event.matches) setMobileMenu(false);
      });

      // 3. Hero preview tabs (Meeting / Notes / Summary)
      const heroTabBtns = document.querySelectorAll('[data-hero-tab]');
      const heroPanels = {
        meeting: document.getElementById('hero-panel-meeting'),
        notes: document.getElementById('hero-panel-notes'),
        summary: document.getElementById('hero-panel-summary'),
        globe: document.getElementById('hero-panel-globe')
      };

      function activateHeroTab(target) {
        heroTabBtns.forEach(function (btn) {
          const isMatch = btn.getAttribute('data-hero-tab') === target;
          if (btn.getAttribute('role') === 'tab') {
            btn.setAttribute('aria-selected', String(isMatch));
            btn.setAttribute('tabindex', isMatch ? '0' : '-1');
            btn.classList.toggle('bg-surface-raised', isMatch);
            btn.classList.toggle('text-on-surface', isMatch);
            btn.classList.toggle('border', isMatch);
            btn.classList.toggle('border-primary-bright/40', isMatch);
            btn.classList.toggle('text-on-surface-muted', !isMatch);
          }
        });
        Object.keys(heroPanels).forEach(function (key) {
          if (heroPanels[key]) {
            heroPanels[key].hidden = key !== target;
          }
        });
      }

      heroTabBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          activateHeroTab(btn.getAttribute('data-hero-tab'));
        });
      });

      // 4. Preview mic & camera toggles
      const micBtn = document.getElementById('preview-mic-btn');
      const micIcon = document.getElementById('preview-mic-icon');
      if (micBtn && micIcon) {
        micBtn.addEventListener('click', function () {
          const active = micBtn.getAttribute('aria-pressed') === 'true';
          micBtn.setAttribute('aria-pressed', String(!active));
          micIcon.textContent = active ? 'mic_off' : 'mic';
          micBtn.classList.toggle('text-error', active);
        });
      }

      const camBtn = document.getElementById('preview-cam-btn');
      const camIcon = document.getElementById('preview-cam-icon');
      if (camBtn && camIcon) {
        camBtn.addEventListener('click', function () {
          const active = camBtn.getAttribute('aria-pressed') === 'true';
          camBtn.setAttribute('aria-pressed', String(!active));
          camIcon.textContent = active ? 'videocam_off' : 'videocam';
          camBtn.classList.toggle('text-error', active);
        });
      }

      // 5. Notes section document tabs (Notes / Summary - light theme)
      const docTabBtns = document.querySelectorAll('[data-doc-tab]');
      const docNotes = document.getElementById('doc-panel-notes');
      const docSummary = document.getElementById('doc-panel-summary');
      docTabBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          const mode = btn.getAttribute('data-doc-tab');
          docTabBtns.forEach(function (b) {
            const selected = b.getAttribute('data-doc-tab') === mode;
            b.setAttribute('aria-selected', String(selected));
            b.classList.toggle('bg-light-surface', selected);
            b.classList.toggle('text-on-light-surface', selected);
            b.classList.toggle('border', selected);
            b.classList.toggle('border-primary/40', selected);
            b.classList.toggle('shadow-sm', selected);
            b.classList.toggle('text-on-light-muted', !selected);
          });
          if (docNotes && docSummary) {
            docNotes.hidden = mode !== 'notes';
            docSummary.hidden = mode !== 'summary';
          }
        });
      });

      // 6. Subtle desktop pointer tilt on hero preview & spotlight on bento cards
      const isTouch = window.matchMedia('(pointer: coarse)').matches;
      const tiltBox = document.getElementById('hero-tilt-container');
      if (!reducedMotion && !isTouch && tiltBox) {
        tiltBox.addEventListener('mousemove', function (e) {
          const rect = tiltBox.getBoundingClientRect();
          const x = (e.clientX - rect.left) / rect.width - 0.5;
          const y = (e.clientY - rect.top) / rect.height - 0.5;
          tiltBox.style.transform = 'perspective(1200px) rotateY(' + (x * 2).toFixed(2) + 'deg) rotateX(' + (-y * 2).toFixed(2) + 'deg)';
        });
        tiltBox.addEventListener('mouseleave', function () {
          tiltBox.style.transform = 'perspective(1200px) rotateY(0deg) rotateX(0deg)';
        });
      }

      if (!isTouch) {
        document.querySelectorAll('.spotlight-card').forEach(function (card) {
          card.addEventListener('mousemove', function (e) {
            const rect = card.getBoundingClientRect();
            card.style.setProperty('--mouse-x', (e.clientX - rect.left) + 'px');
            card.style.setProperty('--mouse-y', (e.clientY - rect.top) + 'px');
          });
        });
      }

      // 7. Next-page section transitions & staggered scroll-triggered animations
      const workflowBeam = document.getElementById('workflow-beam');
      function triggerSectionTransition(section) {
        if (!section || reducedMotion) return;
        section.classList.remove('section-animate-in');
        void section.offsetWidth;
        section.classList.add('section-animate-in');
        section.querySelectorAll('.reveal-on-scroll').forEach(function (el) {
          el.classList.remove('scroll-animate-in');
          void el.offsetWidth;
          el.classList.add('scroll-animate-in');
        });
      }

      if ('IntersectionObserver' in window && !reducedMotion) {
        document.querySelectorAll('section').forEach(function (section) {
          const items = section.querySelectorAll('.reveal-on-scroll');
          items.forEach(function (item, idx) {
            item.style.setProperty('--stagger-delay', Math.min(idx * 75, 350) + 'ms');
          });
        });

        const sectionObserver = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting && hasUserScrolled) {
              entry.target.classList.add('section-animate-in');
              sectionObserver.unobserve(entry.target);
            }
          });
        }, { threshold: 0.12 });

        document.querySelectorAll('[data-section-transition]').forEach(function (sec) {
          sectionObserver.observe(sec);
        });

        const observer = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              if (hasUserScrolled) {
                entry.target.classList.add('scroll-animate-in');
                if (workflowBeam && entry.target.closest('#how-it-works')) {
                  workflowBeam.classList.add('beam-animate-in');
                }
              }
              observer.unobserve(entry.target);
            }
          });
        }, { threshold: 0.12 });

        document.querySelectorAll('.reveal-on-scroll').forEach(function (el) {
          observer.observe(el);
        });
      }

      document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
        anchor.addEventListener('click', function () {
          const id = anchor.getAttribute('href');
          if (!id || id === '#') return;
          const target = document.querySelector(id);
          if (target) {
            hasUserScrolled = true;
            setTimeout(function () {
              triggerSectionTransition(target);
            }, 180);
          }
        });
      });

      // 9. Live Cycling 3D Particle-Sphere Globe with Tilted Orbital Ring
      const heroGlobe = document.getElementById('zmeet-globe-hero');
      const panelRouteLabel = document.getElementById('globe-panel-route');

      const globeHubs = [
        { code: 'ZW', route: 'Harare, ZW ↔ London, UK', lat: -17.8, lon: 31.0 },
        { code: 'ZA', route: 'Harare, ZW ↔ Johannesburg, ZA', lat: -26.2, lon: 28.0 },
        { code: 'KE', route: 'Nairobi, KE ↔ Cairo, EG', lat: -1.3, lon: 36.8 },
        { code: 'NG', route: 'Lagos, NG ↔ London, UK', lat: 6.5, lon: 3.4 },
        { code: 'EG', route: 'Cairo, EG ↔ Frankfurt, DE', lat: 30.0, lon: 31.2 },
        { code: 'UK', route: 'London, UK ↔ New York, US', lat: 51.5, lon: -0.1 },
        { code: 'DE', route: 'Frankfurt, DE ↔ Dubai, AE', lat: 50.1, lon: 8.7 },
        { code: 'US', route: 'New York, US ↔ Toronto, CA', lat: 40.7, lon: -74.0 },
        { code: 'CA', route: 'Toronto, CA ↔ São Paulo, BR', lat: 43.7, lon: -79.4 },
        { code: 'BR', route: 'São Paulo, BR ↔ Harare, ZW', lat: -23.5, lon: -46.6 },
        { code: 'AE', route: 'Dubai, AE ↔ Mumbai, IN', lat: 25.2, lon: 55.3 },
        { code: 'IN', route: 'Mumbai, IN ↔ Singapore, SG', lat: 19.1, lon: 72.9 },
        { code: 'SG', route: 'Singapore, SG ↔ Tokyo, JP', lat: 1.35, lon: 103.8 },
        { code: 'JP', route: 'Tokyo, JP ↔ Sydney, AU', lat: 35.7, lon: 139.7 },
        { code: 'AU', route: 'Sydney, AU ↔ Harare, ZW', lat: -33.9, lon: 151.2 }
      ];

      function latLonToVec(lat, lon) {
        const phi = (90 - lat) * (Math.PI / 180);
        const theta = (lon + 180) * (Math.PI / 180);
        return {
          x: -Math.sin(phi) * Math.cos(theta),
          y: Math.cos(phi),
          z: Math.sin(phi) * Math.sin(theta)
        };
      }

      // Deterministic PRNG for clean, consistent particle placement
      let seed = 4219;
      function rand() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      }

      // Compact geographic landmass polygons (lat, lon) for realistic continent dot-matrix rendering
      const landmassPolygons = [
        // Africa
        [[37,-6],[37,10],[32,12],[32,32],[22,36],[12,44],[11,51],[2,45],[-11,40],[-26,33],[-34,26],[-34,18],[-22,14],[-6,12],[4,9],[5,-8],[15,-17],[28,-13],[35,-6]],
        // Madagascar
        [[-12,49],[-16,50],[-25,47],[-25,44],[-16,44]],
        // Europe
        [[36,-9],[43,-9],[44,-2],[49,-5],[51,2],[54,8],[58,5],[63,5],[70,20],[70,30],[65,30],[60,30],[54,24],[47,29],[45,29],[41,29],[38,24],[38,16],[42,12],[44,8],[43,3],[37,-2]],
        // UK & Ireland
        [[50,-6],[59,-6],[59,2],[51,2]],
        // Asia
        [[70,30],[74,70],[73,115],[68,170],[60,165],[52,141],[40,129],[35,129],[30,122],[22,114],[10,106],[2,103],[8,98],[16,96],[22,90],[8,77],[22,68],[25,58],[30,48],[32,35],[41,29],[47,29],[54,24],[60,30]],
        // Japan
        [[31,130],[36,136],[43,144],[45,142],[39,140],[34,132]],
        // Indonesia / Borneo / New Guinea
        [[-7,106],[-8,115],[-6,115],[-5,105]],
        [[1,109],[5,118],[-3,117],[-3,110]],
        [[-1,131],[-6,147],[-9,147],[-5,134]],
        // Australia
        [[-12,130],[-12,137],[-16,136],[-12,142],[-20,149],[-28,153],[-38,148],[-35,137],[-32,128],[-34,115],[-22,114],[-15,125]],
        // North America
        [[70,-165],[70,-130],[68,-95],[60,-64],[52,-55],[45,-66],[40,-74],[30,-81],[25,-80],[28,-84],[29,-95],[21,-97],[18,-88],[14,-84],[9,-79],[15,-93],[23,-106],[32,-117],[40,-124],[49,-125],[58,-137],[61,-150],[65,-168]],
        // Greenland
        [[60,-44],[68,-53],[78,-68],[83,-32],[76,-18],[68,-26]],
        // South America
        [[11,-74],[10,-62],[5,-52],[0,-50],[-6,-35],[-16,-39],[-23,-42],[-34,-53],[-42,-64],[-54,-68],[-54,-73],[-42,-74],[-30,-71],[-18,-71],[-5,-81],[4,-77]]
      ];

      function pointInPoly(lat, lon, poly) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const yi = poly[i][0], xi = poly[i][1];
          const yj = poly[j][0], xj = poly[j][1];
          const intersect = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-9) + xi);
          if (intersect) inside = !inside;
        }
        return inside;
      }

      function isLand(lat, lon) {
        for (let i = 0; i < landmassPolygons.length; i++) {
          if (pointInPoly(lat, lon, landmassPolygons[i])) return true;
        }
        return false;
      }

      // Build realistic continent dot-matrix + city-light bokeh + outer 3D triangulated wireframe network shell
      const particles = [];
      for (let lat = -82; lat <= 82; lat += 2.4) {
        const radLat = (lat * Math.PI) / 180;
        const ringRadius = Math.cos(radLat);
        const count = Math.max(12, Math.round(ringRadius * 104));
        for (let i = 0; i < count; i++) {
          const lon = (i / count) * 360 - 180;
          const land = isLand(lat, lon);
          if (!land && rand() > 0.14) continue;
          const v = latLonToVec(lat + (rand() - 0.5) * 0.5, lon + (rand() - 0.5) * 0.5);
          const isCity = land && rand() > 0.62;
          const isGold = isCity && rand() > 0.52;
          particles.push({
            x: v.x,
            y: v.y,
            z: v.z,
            land: land,
            city: isCity,
            gold: isGold,
            size: isCity ? (1.8 + rand() * 1.4) : (land ? 1.25 : 0.85),
            bright: isCity || (land && rand() > 0.45)
          });
        }
      }

      // Outer 3D triangulated wireframe network shell extending beyond planet limb
      const outerNodes = [];
      for (let i = 0; i < 46; i++) {
        const lat = (rand() - 0.5) * 144;
        const lon = rand() * 360 - 180;
        const v = latLonToVec(lat, lon);
        const lift = 1.09 + rand() * 0.13;
        outerNodes.push({
          x: v.x * lift,
          y: v.y * lift,
          z: v.z * lift,
          amber: i % 5 === 0,
          emerald: i % 3 === 0
        });
      }
      const outerEdges = [];
      for (let i = 0; i < outerNodes.length; i++) {
        const dists = [];
        for (let j = 0; j < outerNodes.length; j++) {
          if (i === j) continue;
          const dx = outerNodes[i].x - outerNodes[j].x;
          const dy = outerNodes[i].y - outerNodes[j].y;
          const dz = outerNodes[i].z - outerNodes[j].z;
          dists.push({ j: j, d: dx * dx + dy * dy + dz * dz });
        }
        dists.sort(function (a, b) { return a.d - b.d; });
        for (let k = 0; k < 3; k++) {
          const j = dists[k].j;
          if (i < j && dists[k].d < 0.72) {
            outerEdges.push([i, j]);
          }
        }
      }

      const globeAura = document.getElementById('globe-aura');
      const pinHarare = document.querySelector('[data-node-pin="harare"]');
      const pinCairo = document.querySelector('[data-node-pin="cairo"]');
      const pinFrankfurt = document.querySelector('[data-node-pin="frankfurt"]');

      const primaryNodes = [
        { key: 'harare', el: pinHarare, vec: latLonToVec(-17.8, 31.0), color: 'emerald' },
        { key: 'cairo', el: pinCairo, vec: latLonToVec(30.0, 31.2), color: 'cyan' },
        { key: 'frankfurt', el: pinFrankfurt, vec: latLonToVec(50.1, 8.7), color: 'cyan' }
      ];

      function drawGlobe(canvas, rotY, orbitAngle, opts) {
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const o = opts || {};
        const offsetY = typeof o.offsetY === 'number' ? o.offsetY : 0;
        const glow = typeof o.glow === 'number' ? o.glow : 1;
        const ringVis = typeof o.ringVis === 'number' ? o.ringVis : 1;
        const impactRipple = typeof o.impactRipple === 'number' ? o.impactRipple : 0;
        const igniteWave = typeof o.igniteWave === 'number' ? o.igniteWave : 0;

        const w = canvas.width;
        const h = canvas.height;
        const cx = w / 2;
        const baseCy = h / 2;
        const cy = baseCy + offsetY;
        const radius = Math.min(w, h) * 0.37;
        const tiltX = 0.22;
        const cosX = Math.cos(tiltX);
        const sinX = Math.sin(tiltX);
        const cosY = Math.cos(rotY);
        const sinY = Math.sin(rotY);

        ctx.clearRect(0, 0, w, h);

        // Surface contact shadow & landing ripple at base surface line
        const surfaceY = baseCy + radius + 16;
        const heightFactor = Math.max(0.25, 1 - Math.abs(offsetY) / 90);
        const shadowGrad = ctx.createRadialGradient(cx, surfaceY, 4, cx, surfaceY, radius * 0.85 * heightFactor);
        shadowGrad.addColorStop(0, 'rgba(56, 189, 248, ' + (0.28 * heightFactor * (0.4 + 0.6 * glow)).toFixed(2) + ')');
        shadowGrad.addColorStop(1, 'rgba(5, 6, 8, 0)');
        ctx.save();
        ctx.translate(cx, surfaceY);
        ctx.scale(1, 0.16);
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.85 * heightFactor, 0, Math.PI * 2);
        ctx.fillStyle = shadowGrad;
        ctx.fill();
        if (impactRipple > 0 && impactRipple < 1) {
          ctx.beginPath();
          ctx.arc(0, 0, radius * (0.45 + impactRipple * 0.65), 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(56, 189, 248, ' + ((1 - impactRipple) * 0.55).toFixed(2) + ')';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();

        function project(pt) {
          const x1 = pt.x * cosY - pt.z * sinY;
          const z1 = pt.x * sinY + pt.z * cosY;
          const y2 = pt.y * cosX - z1 * sinX;
          const z2 = pt.y * sinX + z1 * cosX;
          return { x: cx + x1 * radius, y: cy - y2 * radius, z: z2 };
        }

        // Project outer 3D wireframe network nodes
        const projOuter = [];
        for (let i = 0; i < outerNodes.length; i++) {
          projOuter.push(project(outerNodes[i]));
        }

        // 1. Back half of outer 3D triangulated wireframe network mesh (behind sphere)
        if (ringVis > 0.05) {
          ctx.lineWidth = 0.85;
          for (let e = 0; e < outerEdges.length; e++) {
            const a = projOuter[outerEdges[e][0]];
            const b = projOuter[outerEdges[e][1]];
            if (a.z < 0 && b.z < 0) {
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.strokeStyle = 'rgba(56, 189, 248, ' + (0.14 * ringVis).toFixed(2) + ')';
              ctx.stroke();
            }
          }
        }

        // 2. Photorealistic 3D Shaded Planetary Sphere Body + Dual-Tone Atmospheric Rim
        const sphereGrad = ctx.createRadialGradient(
          cx + radius * 0.36, cy - radius * 0.24, radius * 0.06,
          cx, cy, radius
        );
        sphereGrad.addColorStop(0, 'rgba(20, 72, 96, ' + (0.95 * glow).toFixed(2) + ')');
        sphereGrad.addColorStop(0.45, 'rgba(10, 28, 52, ' + (0.98 * glow).toFixed(2) + ')');
        sphereGrad.addColorStop(0.84, 'rgba(5, 11, 22, 0.99)');
        sphereGrad.addColorStop(1, 'rgba(56, 189, 248, ' + (0.42 * glow).toFixed(2) + ')');

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = sphereGrad;
        ctx.fill();
        ctx.clip();

        // Warm golden-amber horizon glow on lower-left limb (matches reference lighting)
        const amberRim = ctx.createRadialGradient(
          cx - radius * 0.72, cy + radius * 0.68, radius * 0.05,
          cx - radius * 0.45, cy + radius * 0.45, radius * 0.85
        );
        amberRim.addColorStop(0, 'rgba(251, 191, 36, ' + (0.28 * glow).toFixed(2) + ')');
        amberRim.addColorStop(0.5, 'rgba(245, 158, 11, ' + (0.10 * glow).toFixed(2) + ')');
        amberRim.addColorStop(1, 'rgba(5, 6, 8, 0)');
        ctx.fillStyle = amberRim;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

        // Filled shaded continent landmass silhouettes (front hemisphere)
        for (let pIdx = 0; pIdx < landmassPolygons.length; pIdx++) {
          const poly = landmassPolygons[pIdx];
          let frontCount = 0;
          const pts = [];
          for (let k = 0; k < poly.length; k++) {
            const gp = project(latLonToVec(poly[k][0], poly[k][1]));
            pts.push(gp);
            if (gp.z > -0.1) frontCount++;
          }
          if (frontCount < 3) continue;
          ctx.beginPath();
          for (let k = 0; k < pts.length; k++) {
            if (k === 0) ctx.moveTo(pts[k].x, pts[k].y);
            else ctx.lineTo(pts[k].x, pts[k].y);
          }
          ctx.closePath();
          ctx.fillStyle = 'rgba(18, 56, 68, ' + (0.68 * glow).toFixed(2) + ')';
          ctx.fill();
          ctx.strokeStyle = 'rgba(110, 231, 183, ' + (0.24 * glow).toFixed(2) + ')';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }

        // Crisp latitude & longitude graticule grid lines
        ctx.strokeStyle = 'rgba(186, 230, 253, ' + (0.14 * glow).toFixed(3) + ')';
        ctx.lineWidth = 0.75;
        for (let lat = -60; lat <= 60; lat += 30) {
          ctx.beginPath();
          let started = false;
          for (let lon = -180; lon <= 180; lon += 6) {
            const gp = project(latLonToVec(lat, lon));
            if (gp.z > 0) {
              if (!started) { ctx.moveTo(gp.x, gp.y); started = true; }
              else { ctx.lineTo(gp.x, gp.y); }
            } else { started = false; }
          }
          ctx.stroke();
        }
        for (let lon = -180; lon < 180; lon += 30) {
          ctx.beginPath();
          let started = false;
          for (let lat = -85; lat <= 85; lat += 5) {
            const gp = project(latLonToVec(lat, lon));
            if (gp.z > 0) {
              if (!started) { ctx.moveTo(gp.x, gp.y); started = true; }
              else { ctx.lineTo(gp.x, gp.y); }
            } else { started = false; }
          }
          ctx.stroke();
        }

        // 2b. Glowing city-light bokeh & continent dot-matrix (front hemisphere)
        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          const p = project(pt);
          if (p.z < -0.05) continue;
          const depth = Math.max(0, p.z);

          if (pt.city) {
            const cAlpha = Math.min(0.95, (0.42 + depth * 0.52) * glow);
            ctx.fillStyle = pt.gold
              ? 'rgba(253, 224, 71, ' + cAlpha.toFixed(2) + ')'
              : 'rgba(186, 230, 253, ' + cAlpha.toFixed(2) + ')';
            ctx.beginPath();
            ctx.arc(p.x, p.y, pt.size * (0.45 + depth * 0.35), 0, Math.PI * 2);
            ctx.fill();
          } else if (pt.land) {
            const alpha = Math.min(0.85, (0.26 + depth * 0.45) * glow);
            ctx.fillStyle = 'rgba(56, 189, 248, ' + alpha.toFixed(2) + ')';
            ctx.beginPath();
            ctx.arc(p.x, p.y, pt.size * 0.55, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

        // Crisp atmospheric Fresnel rim glow around sphere
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(110, 231, 183, ' + (0.45 * glow).toFixed(2) + ')';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // 2b-outer. Front & limb 3D triangulated wireframe network mesh extending outside globe
        if (ringVis > 0.05) {
          ctx.lineWidth = 0.9;
          for (let e = 0; e < outerEdges.length; e++) {
            const a = projOuter[outerEdges[e][0]];
            const b = projOuter[outerEdges[e][1]];
            if (a.z >= -0.15 || b.z >= -0.15) {
              const avgZ = (a.z + b.z) * 0.5;
              const eAlpha = Math.min(0.48, Math.max(0.10, (0.24 + avgZ * 0.24) * ringVis));
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.strokeStyle = e % 3 === 0
                ? 'rgba(16, 185, 129, ' + eAlpha.toFixed(2) + ')'
                : 'rgba(56, 189, 248, ' + eAlpha.toFixed(2) + ')';
              ctx.stroke();
            }
          }
          for (let i = 0; i < projOuter.length; i++) {
            const op = projOuter[i];
            if (op.z < -0.1) continue;
            const nAlpha = Math.min(0.95, (0.35 + op.z * 0.6) * ringVis);
            const nodeColor = outerNodes[i].amber
              ? '251, 191, 36'
              : (outerNodes[i].emerald ? '16, 185, 129' : '56, 189, 248');
            const nGlow = ctx.createRadialGradient(op.x, op.y, 0.5, op.x, op.y, 7);
            nGlow.addColorStop(0, 'rgba(244, 247, 252, ' + nAlpha.toFixed(2) + ')');
            nGlow.addColorStop(0.45, 'rgba(' + nodeColor + ', ' + (nAlpha * 0.75).toFixed(2) + ')');
            nGlow.addColorStop(1, 'rgba(' + nodeColor + ', 0)');
            ctx.beginPath();
            ctx.arc(op.x, op.y, 7, 0, Math.PI * 2);
            ctx.fillStyle = nGlow;
            ctx.fill();
          }
        }

        // 2c. Pulsing Cyan (#38BDF8) & Emerald (#10B981) Fiber-Optic Routing Arcs (Harare, Cairo, Frankfurt + global relays)
        const pulsePhase = typeof o.pulsePhase === 'number' ? o.pulsePhase : 0;
        const arcVis = Math.max(0, Math.min(1, glow * 1.05));
        if (arcVis > 0.15) {
          function drawArcPair(pa, pb, colorRgb, packetRgb, speedOffset, liftFactor) {
            if (pa.z < -0.25 && pb.z < -0.25) return;
            const midX = (pa.x + pb.x) * 0.5;
            const midY = (pa.y + pb.y) * 0.5;
            const dx = midX - cx;
            const dy = midY - cy;
            const dist = Math.hypot(dx, dy) || 1;
            const lift = radius * (liftFactor || 0.36);
            const ctrlX = midX + (dx / dist) * lift;
            const ctrlY = midY + (dy / dist) * lift;

            const wave = 0.5 + 0.5 * Math.sin(pulsePhase * 2.6 + speedOffset * 3.1);
            const arcAlpha = (0.35 + wave * 0.55) * arcVis;

            ctx.beginPath();
            ctx.moveTo(pa.x, pa.y);
            ctx.quadraticCurveTo(ctrlX, ctrlY, pb.x, pb.y);
            ctx.strokeStyle = 'rgba(' + colorRgb + ', ' + arcAlpha.toFixed(2) + ')';
            ctx.lineWidth = 1.6 + wave * 0.85;
            ctx.stroke();

            // Animated glowing light packet traveling along the path
            const t = (pulsePhase * 0.42 + speedOffset) % 1;
            const inv = 1 - t;
            const px = inv * inv * pa.x + 2 * inv * t * ctrlX + t * t * pb.x;
            const py = inv * inv * pa.y + 2 * inv * t * ctrlY + t * t * pb.y;

            const pGlow = ctx.createRadialGradient(px, py, 0.5, px, py, 8);
            pGlow.addColorStop(0, 'rgba(244, 247, 252, ' + arcVis.toFixed(2) + ')');
            pGlow.addColorStop(0.45, 'rgba(' + packetRgb + ', ' + (0.85 * arcVis).toFixed(2) + ')');
            pGlow.addColorStop(1, 'rgba(' + packetRgb + ', 0)');
            ctx.beginPath();
            ctx.arc(px, py, 8, 0, Math.PI * 2);
            ctx.fillStyle = pGlow;
            ctx.fill();
          }

          // Primary ZCHPC Routing Corridor: Harare <-> Cairo (Cyan), Cairo <-> Frankfurt (Emerald), Harare <-> Frankfurt (Cyan)
          const pHarare = project(primaryNodes[0].vec);
          const pCairo = project(primaryNodes[1].vec);
          const pFrankfurt = project(primaryNodes[2].vec);

          drawArcPair(pHarare, pCairo, '56, 189, 248', '56, 189, 248', 0.1, 0.34);
          drawArcPair(pCairo, pFrankfurt, '16, 185, 129', '16, 185, 129', 0.45, 0.30);
          drawArcPair(pHarare, pFrankfurt, '56, 189, 248', '16, 185, 129', 0.72, 0.48);

          // Secondary global hub arcs
          const projectedHubs = [];
          for (let hIdx = 0; hIdx < globeHubs.length; hIdx++) {
            projectedHubs.push(project(latLonToVec(globeHubs[hIdx].lat, globeHubs[hIdx].lon)));
          }
          for (let hIdx = 0; hIdx < projectedHubs.length; hIdx += 3) {
            const a = projectedHubs[hIdx];
            const b = projectedHubs[(hIdx + 2) % projectedHubs.length];
            if (a.z > 0 && b.z > 0) {
              drawArcPair(a, b, '56, 189, 248', '0, 229, 255', hIdx * 0.17, 0.26);
            }
          }

          // Primary node beacons & Floating Glassmorphic Node Badges anchored to 3D rotation
          for (let nIdx = 0; nIdx < primaryNodes.length; nIdx++) {
            const node = primaryNodes[nIdx];
            const np = project(node.vec);
            const isEm = node.color === 'emerald';
            if (np.z > -0.05) {
              const beaconPulse = 0.5 + 0.5 * Math.sin(pulsePhase * 3.2 + nIdx * 1.3);
              const bAlpha = (0.55 + beaconPulse * 0.45) * arcVis;
              const bGlow = ctx.createRadialGradient(np.x, np.y, 1, np.x, np.y, 13);
              bGlow.addColorStop(0, isEm ? 'rgba(16, 185, 129, ' + bAlpha.toFixed(2) + ')' : 'rgba(56, 189, 248, ' + bAlpha.toFixed(2) + ')');
              bGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
              ctx.beginPath();
              ctx.arc(np.x, np.y, 13, 0, Math.PI * 2);
              ctx.fillStyle = bGlow;
              ctx.fill();

              ctx.beginPath();
              ctx.arc(np.x, np.y, 3.0, 0, Math.PI * 2);
              ctx.fillStyle = '#F4F7FC';
              ctx.fill();
            }

            if (node.el) {
              const pinVis = np.z > 0.14 ? Math.min(1, (np.z - 0.14) / 0.22) * arcVis : 0;
              node.el.style.left = ((np.x / w) * 100).toFixed(2) + '%';
              node.el.style.top = ((np.y / h) * 100).toFixed(2) + '%';
              node.el.style.opacity = pinVis.toFixed(2);
            }
          }
        }

        // Ignition pulse shockwave on 3rd glow
        if (igniteWave > 0 && igniteWave < 1) {
          ctx.beginPath();
          ctx.arc(cx, cy, radius * (0.95 + igniteWave * 0.4), 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(56, 189, 248, ' + ((1 - igniteWave) * 0.5).toFixed(2) + ')';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

      }

      if (heroGlobe) {
        let angleY = 1.95; // Faces Africa & Europe (Harare, Cairo, Frankfurt) on load
        let orbitAngle = 2.35;
        let hubIdx = 0;

        if (reducedMotion) {
          drawGlobe(heroGlobe, angleY, orbitAngle, { offsetY: 0, glow: 1, ringVis: 1 });
        } else {
          // Synchronous initial frame (visible immediately on load)
          drawGlobe(heroGlobe, angleY, orbitAngle, { offsetY: -46, glow: 0.35, ringVis: 0.12 });
          if (globeAura) globeAura.style.opacity = '0.25';

          let bootStart = 0;
          let lastCycle = 0;
          let frame = 0;
          let visible = false;
          let pausedAt = 0;

          function easeOutCubic(t) {
            return 1 - Math.pow(1 - t, 3);
          }

          function tickGlobe(now) {
            if (!bootStart) bootStart = lastCycle = now;
            const elapsed = now - bootStart;
            let offsetY = 0;
            let glow = 1;
            let ringVis = 1;
            let impactRipple = 0;
            let igniteWave = 0;
            let spinFactor = 1;

            if (elapsed < 880) {
              // Phase 1: Drop onto surface + two physical settle bounces
              spinFactor = 0.08;
              glow = 0.28;
              ringVis = 0.08;
              if (elapsed < 500) {
                const t = elapsed / 500;
                offsetY = -58 * (1 - t * t);
              } else if (elapsed < 720) {
                const t = (elapsed - 500) / 220;
                offsetY = -22 * Math.sin(t * Math.PI);
                impactRipple = t;
                glow = 0.34;
              } else {
                const t = (elapsed - 720) / 160;
                offsetY = -7 * Math.sin(t * Math.PI);
                glow = 0.28;
              }
            } else if (elapsed < 1380) {
              // Phase 2: Glow attempt #1 (pulses up then dims)
              const t = (elapsed - 880) / 500;
              const pulse = Math.sin(t * Math.PI);
              glow = 0.24 + pulse * 0.42;
              ringVis = 0.08 + pulse * 0.22;
              spinFactor = 0.1 + pulse * 0.15;
            } else if (elapsed < 1880) {
              // Phase 3: Glow attempt #2 (stronger pulse then brief dip before ignition)
              const t = (elapsed - 1380) / 500;
              const pulse = Math.sin(t * Math.PI);
              glow = 0.24 + pulse * 0.62;
              ringVis = 0.10 + pulse * 0.38;
              spinFactor = 0.12 + pulse * 0.25;
            } else if (elapsed < 2520) {
              // Phase 4: 3rd attempt — ignites, comes to life, and launches steady animation
              const t = easeOutCubic((elapsed - 1880) / 640);
              glow = 0.28 + 0.72 * t;
              ringVis = 0.15 + 0.85 * t;
              igniteWave = (elapsed - 1880) / 640;
              spinFactor = 0.2 + 0.8 * t;
            }

            if (globeAura) {
              globeAura.style.opacity = String(Math.min(1, 0.2 + glow * 0.8).toFixed(2));
            }

            angleY += 0.0045 * spinFactor;
            orbitAngle += 0.014 * spinFactor;

            if (elapsed >= 2520 && now - lastCycle > 2200) {
              lastCycle = now;
              hubIdx = (hubIdx + 1) % globeHubs.length;
              const hub = globeHubs[hubIdx];
              if (panelRouteLabel) panelRouteLabel.textContent = hub.route;
            }

            drawGlobe(heroGlobe, angleY, orbitAngle, {
              offsetY: offsetY,
              glow: glow,
              ringVis: ringVis,
              impactRipple: impactRipple,
              igniteWave: igniteWave,
              pulsePhase: elapsed * 0.001
            });
            frame = requestAnimationFrame(tickGlobe);
          }

          function syncGlobe() {
            if (visible && !document.hidden) {
              if (frame) return;
              if (bootStart && pausedAt) {
                const gap = performance.now() - pausedAt;
                bootStart += gap;
                lastCycle += gap;
              }
              pausedAt = 0;
              frame = requestAnimationFrame(tickGlobe);
            } else if (frame) {
              cancelAnimationFrame(frame);
              frame = 0;
              pausedAt = performance.now();
            }
          }
          const globeObserver = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            syncGlobe();
          });
          globeObserver.observe(heroGlobe);
          document.addEventListener('visibilitychange', syncGlobe);
        }
      }

      // 9c. Interactive Speaker / Grid / Share Tiles + Live Stage Morphing inside #video-zoom-card
      const interactiveVideoTiles = document.querySelectorAll('[data-video-tile][data-tile-mode]');
      const stageViews = document.querySelectorAll('[data-stage-view]');
      const featuresTelemetryBadge = document.getElementById('features-telemetry');
      const tileModeLabels = {
        speaker: 'Speaker layout',
        grid: 'Grid layout',
        share: 'Screen-share layout'
      };
      if (interactiveVideoTiles.length) {
        interactiveVideoTiles.forEach(function (tile) {
          tile.addEventListener('click', function () {
            const mode = tile.getAttribute('data-tile-mode') || 'speaker';
            interactiveVideoTiles.forEach(function (btn) {
              const isActive = btn === tile;
              btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
              btn.classList.toggle('bg-surface-raised/85', isActive);
              btn.classList.toggle('bg-surface-raised/60', !isActive);
              btn.classList.toggle('border-primary-bright/75', isActive);
              btn.classList.toggle('border-outline-subtle', !isActive);
              btn.classList.toggle('shadow-[0_0_16px_rgba(56,189,248,0.18)]', isActive);
              const icon = btn.querySelector('.material-symbols-outlined');
              const label = btn.querySelector('span:last-child');
              if (icon) {
                icon.classList.toggle('text-primary-bright', isActive);
                icon.classList.toggle('text-on-surface-muted', !isActive);
              }
              if (label) {
                label.classList.toggle('text-primary-bright', isActive);
                label.classList.toggle('text-on-surface-muted', !isActive);
              }
            });
            stageViews.forEach(function (view) {
              const match = view.getAttribute('data-stage-view') === mode;
              if (match) view.removeAttribute('hidden');
              else view.setAttribute('hidden', '');
            });
            if (featuresTelemetryBadge && tileModeLabels[mode]) {
              featuresTelemetryBadge.textContent = tileModeLabels[mode];
            }
          });
        });
      }

      const features = document.getElementById('features');
      const loadScript = file => new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL(file, assetBase).href;
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });

      const whenNear = (element, load, margin = "160px") => {
        const observer = new IntersectionObserver(([entry]) => {
          if (entry.isIntersecting) {
            observer.disconnect();
            load();
          }
        }, { rootMargin: margin });
        observer.observe(element);
      };

      whenNear(document.getElementById('video-stage-preview'), () => features.classList.add('portraits-loaded'));
      const desktopMotion = window.matchMedia('(min-width: 1180px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
      const joinButton = document.getElementById('join-meeting-btn');
      if (desktopMotion.matches) {
        joinButton.addEventListener('pointerenter', () => {
          if (desktopMotion.matches) loadScript('pointer.js').catch(() => {});
        }, { once: true });
        const loadScroll = () => whenNear(features, () => {
          if (!desktopMotion.matches) return;
          loadScript('gsap.min.js').then(() => loadScript('ScrollTrigger.min.js')).then(setupScrollEffects).catch(() => {});
        });
        if (window.scrollY > 0) loadScroll();
        else window.addEventListener('scroll', loadScroll, { passive: true, once: true });
      }

      function setupScrollEffects() {
        gsap.registerPlugin(ScrollTrigger);

        // Persistent Control-Room Continuity (grid, ambient glow, velocity-reactive pulse line)
        const controlGrid = document.getElementById('control-grid');
        const controlGlow = document.getElementById('control-glow');
        const controlPulse = document.getElementById('control-pulse-line');

        if (controlGrid && controlGlow && controlPulse) {
          const gridYTo = gsap.quickTo(controlGrid, 'y', { duration: 0.45, ease: 'power3.out' });
          const glowYTo = gsap.quickTo(controlGlow, 'y', { duration: 0.6, ease: 'power3.out' });
          const pulseOpacityTo = gsap.quickTo(controlPulse, 'opacity', { duration: 0.28, ease: 'power2.out' });
          const pulseScaleTo = gsap.quickTo(controlPulse, 'scaleX', { duration: 0.28, ease: 'power2.out' });

          ScrollTrigger.create({
            trigger: document.body,
            start: 'top top',
            end: 'bottom bottom',
            onUpdate: function (self) {
              const progress = self.progress;
              const vel = Math.min(1, Math.abs(self.getVelocity()) / 1600);
              gridYTo(-progress * 48);
              glowYTo(progress * 64);
              pulseOpacityTo(0.32 + vel * 0.58);
              pulseScaleTo(1 + vel * 2.5);
            }
          });
        }

        // Continuous Scrubbed Z-Space Depth & Parallax (scale: 0.97, slight dim)
        const stackSections = gsap.utils.toArray('[data-stack-section]');
        stackSections.forEach(function (sec, idx) {
          if (idx === stackSections.length - 1) return;
          gsap.to(sec, {
            scale: 0.97,
            opacity: 0.55,
            ease: 'none',
            scrollTrigger: {
              trigger: sec,
              start: 'top top',
              end: 'bottom top',
              scrub: true
            }
          });
        });

        // Scrubbed Horizon Arc & Hero Globe Parallax
        gsap.utils.toArray('[data-horizon-arc]').forEach(function (arc) {
          gsap.to(arc, {
            y: -36,
            ease: 'none',
            scrollTrigger: {
              trigger: arc.parentElement,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true
            }
          });
        });

        const globeHeroEl = document.getElementById('globe-stage');
        if (globeHeroEl && stackSections[0]) {
          gsap.to(globeHeroEl, {
            y: -28,
            scale: 0.96,
            ease: 'none',
            scrollTrigger: {
              trigger: stackSections[0],
              start: 'top top',
              end: 'bottom top',
              scrub: true
            }
          });
        }

        // 3-Beat Staggered Section Entrances (hardware-precision power3.out, crisp at rest)
        stackSections.forEach(function (sec, idx) {
          if (idx === 0) return; // Hero has immediate load choreography
          const beat1 = sec.querySelectorAll('[data-beat="1"]');
          const beat2 = sec.querySelectorAll('[data-beat="2"]');
          const arcEl = sec.querySelectorAll('[data-horizon-arc]');
          const cards = sec.querySelectorAll('[data-beat-card]');

          ScrollTrigger.create({
            trigger: sec,
            start: 'top 80%',
            once: true,
            onEnter: function () {
              const tl = gsap.timeline();
              if (beat1.length) {
                tl.fromTo(beat1,
                  { y: 28, filter: 'blur(6px)' },
                  { y: 0, filter: 'blur(0px)', duration: 0.48, ease: 'power3.out', clearProps: 'transform,filter' },
                  0
                );
              }
              if (beat2.length) {
                tl.fromTo(beat2,
                  { y: 22 },
                  { y: 0, duration: 0.45, ease: 'power3.out', clearProps: 'transform' },
                  0.12
                );
              }
              if (arcEl.length) {
                tl.fromTo(arcEl,
                  { scale: 0.92 },
                  { scale: 1, duration: 0.55, ease: 'power3.out', clearProps: 'transform' },
                  0.20
                );
              }
              if (cards.length) {
                tl.fromTo(cards,
                  { y: 24, scale: 0.97 },
                  { y: 0, scale: 1, duration: 0.48, stagger: 0.08, ease: 'power3.out', clearProps: 'transform' },
                  0.20
                );
              }
            }
          });
        });

        // Desktop-only Pinned Interactive Viewports (keeps mobile scroll natural)
        const mm = gsap.matchMedia();
        mm.add('(min-width: 1024px)', function () {
          // A. Pinned Video Conferencing UI Viewport (#features)
          const featuresSec = document.getElementById('features');
          const videoCard = document.getElementById('video-zoom-card');
          const videoGrid = document.getElementById('video-call-grid');
          const featuresTelemetry = document.getElementById('features-telemetry');
          const videoTiles = gsap.utils.toArray('[data-video-tile]');

          if (featuresSec && videoCard && videoGrid) {
            const featTl = gsap.timeline({
              scrollTrigger: {
                trigger: featuresSec,
                start: 'top top',
                end: '+=35%',
                pin: true,
                scrub: 0.45,
                anticipatePin: 1,
                onUpdate: function (self) {
                  if (!featuresTelemetry) return;
                  if (self.progress < 0.33) {
                    featuresTelemetry.textContent = 'Adaptive HD';
                  } else if (self.progress < 0.72) {
                    featuresTelemetry.textContent = '1080p • 14ms';
                  } else {
                    featuresTelemetry.textContent = '60fps • Active';
                  }
                }
              }
            });

            featTl
              .to(videoCard, { scale: 1.05, ease: 'power3.out', duration: 0.5 }, 0)
              .to(videoGrid, { scale: 1.07, ease: 'power3.out', duration: 0.6 }, 0.08)
              .to(videoTiles, {
                borderColor: 'rgba(105, 215, 245, 0.88)',
                y: -4,
                stagger: 0.14,
                duration: 0.4
              }, 0.2);
          }

          // B. Pinned ZCHPC Server Infrastructure Viewport (#security) with Fiber-Optic Lighting
          const securitySec = document.getElementById('security');
          const fiberPaths = gsap.utils.toArray('[data-fiber-path]');
          const infraCards = gsap.utils.toArray('[data-infra-card]');

          if (securitySec) {
            fiberPaths.forEach(function (path) {
              const len = path.getTotalLength ? path.getTotalLength() : 900;
              gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
            });

            const secTl = gsap.timeline({
              scrollTrigger: {
                trigger: securitySec,
                start: 'top top',
                end: '+=35%',
                pin: true,
                scrub: 0.45,
                anticipatePin: 1
              }
            });

            if (fiberPaths.length) {
              secTl.to(fiberPaths, {
                strokeDashoffset: 0,
                ease: 'power2.out',
                stagger: 0.12,
                duration: 0.65
              }, 0);
            }
            if (infraCards.length) {
              secTl.to(infraCards, {
                y: -6,
                borderColor: 'rgba(105, 215, 245, 0.45)',
                stagger: 0.12,
                duration: 0.5
              }, 0.18);
            }
          }
        });
      }
    })();
