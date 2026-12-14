
    (function () {
      const assetBase = new URL(".", document.currentScript.src);
      const economical = navigator.connection?.saveData || navigator.hardwareConcurrency <= 4;
      const reducedMotion = economical || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
        if (!element) return;
        if (!window.IntersectionObserver) return load();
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
      whenNear(document.getElementById('zmeet-globe-hero'), () => {
        const load = () => import(new URL('globe.js', assetBase).href)
          .then(module => module.startGlobe(reducedMotion || !desktopMotion.matches || !window.IntersectionObserver))
          .catch(error => console.warn('Globe unavailable', error));
        if (window.requestIdleCallback) requestIdleCallback(load, { timeout: 900 });
        else setTimeout(load, 60);
      }, '0px');
      if (!reducedMotion && desktopMotion.matches) {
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
