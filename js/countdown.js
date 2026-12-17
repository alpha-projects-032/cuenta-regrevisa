/* ==========================================================================
   Cuenta regresiva decembrina
   - Tres fechas configurables en EVENTS (mes, día, hora y minuto en hora de
     El Salvador, UTC-6 durante todo el año).
   - Renovación automática cada año: el día del evento se celebra todo el día
     y, al día siguiente, el contador apunta al próximo año.
   ========================================================================== */

(() => {
    'use strict';

    const SECOND_MS = 1000;

    /* El Salvador usa UTC-6 todo el año (no tiene horario de verano). */
    const EL_SALVADOR_OFFSET_MS = -6 * 60 * 60 * 1000;

    /* Cambia aquí las fechas. "month" es el mes real (1 = enero, 12 = diciembre).
       Las horas y minutos se interpretan siempre en hora de El Salvador (UTC-6),
       sin importar la zona horaria del dispositivo del visitante. */
    const EVENTS = [
        {
            id: 'dec23',
            name: '23 de diciembre',
            targetLabel: 'el 23 de diciembre',
            month: 12,
            day: 23,
            hour: 23,
            minute: 59,
            shortDate: '23 dic',
            celebration: '¡Hoy es 23 de diciembre!',
            ariaToday: '¡Hoy es 23 de diciembre! La cuenta regresiva ha terminado.'
        },
        {
            id: 'noel',
            name: 'Navidad',
            targetLabel: 'Navidad',
            month: 12,
            day: 25,
            hour: 0,
            minute: 0,
            shortDate: '25 dic',
            celebration: '¡Feliz Navidad!',
            ariaToday: '¡Feliz Navidad! La cuenta regresiva ha terminado.'
        },
        {
            id: 'newyear',
            name: 'Año Nuevo',
            targetLabel: 'Año Nuevo',
            month: 1,
            day: 1,
            hour: 0,
            minute: 0,
            shortDate: '1 ene',
            celebration: '¡Feliz Año Nuevo!',
            ariaToday: '¡Feliz Año Nuevo! La cuenta regresiva ha terminado.'
        }
    ];

    /* ----------------------------------------------------------------------
       Cálculo de fechas
       ---------------------------------------------------------------------- */

    /** Convierte una fecha/hora local de El Salvador (UTC-6) a milisegundos UTC. */
    function toElSalvadorTimestamp(year, month, day, hour, minute) {
        return Date.UTC(year, month - 1, day, hour, minute, 0, 0) - EL_SALVADOR_OFFSET_MS;
    }

    /** Año calendario de El Salvador para un instante dado. */
    function getElSalvadorYear(nowMs) {
        return new Date(nowMs + EL_SALVADOR_OFFSET_MS).getUTCFullYear();
    }

    /**
     * Devuelve la ocurrencia vigente de un evento, siempre calculada en hora de
     * El Salvador (UTC-6), sin importar la zona horaria del dispositivo.
     * Durante todo el día del evento se conserva la fecha de este año (para
     * mostrar la celebración); a partir del día siguiente salta al próximo año.
     */
    function getOccurrence(event, nowMs) {
        const year = getElSalvadorYear(nowMs);
        const endOfTargetDay = toElSalvadorTimestamp(year, event.month, event.day + 1, 0, 0);
        const targetYear = nowMs >= endOfTargetDay ? year + 1 : year;

        return {
            timestamp: toElSalvadorTimestamp(targetYear, event.month, event.day, event.hour, event.minute),
            year: targetYear
        };
    }

    /** Descompone el tiempo restante en días, horas, minutos y segundos. */
    function getRemaining(targetTimestamp, nowMs) {
        const totalSeconds = Math.max(0, Math.ceil((targetTimestamp - nowMs) / SECOND_MS));

        return {
            totalSeconds,
            days: Math.floor(totalSeconds / 86400),
            hours: Math.floor((totalSeconds % 86400) / 3600),
            minutes: Math.floor((totalSeconds % 3600) / 60),
            seconds: totalSeconds % 60
        };
    }

    function pad(value) {
        return String(value).padStart(2, '0');
    }

    function formatQuantity(value, singular, plural) {
        return `${value} ${value === 1 ? singular : plural}`;
    }

    function buildAriaLabel(event, remaining) {
        if (remaining.totalSeconds === 0) {
            return event.ariaToday;
        }

        const parts = [];
        if (remaining.days > 0) parts.push(formatQuantity(remaining.days, 'día', 'días'));
        if (remaining.hours > 0) parts.push(formatQuantity(remaining.hours, 'hora', 'horas'));
        if (remaining.minutes > 0) parts.push(formatQuantity(remaining.minutes, 'minuto', 'minutos'));

        if (parts.length === 0) {
            return `Falta menos de un minuto para ${event.targetLabel}.`;
        }

        const list = parts.length === 1
            ? parts[0]
            : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
        const amount = remaining.days + remaining.hours + remaining.minutes;

        return `${amount === 1 ? 'Falta' : 'Faltan'} ${list} para ${event.targetLabel}.`;
    }

    /* ----------------------------------------------------------------------
       Contadores
       ---------------------------------------------------------------------- */

    const announcer = document.getElementById('announcer');
    let hasRendered = false;

    const cards = EVENTS.map((event) => {
        const root = document.querySelector(`[data-event="${event.id}"]`);
        if (!root) return null;

        return {
            event,
            root,
            values: {
                days: root.querySelector('[data-unit="days"]'),
                hours: root.querySelector('[data-unit="hours"]'),
                minutes: root.querySelector('[data-unit="minutes"]'),
                seconds: root.querySelector('[data-unit="seconds"]')
            },
            timer: root.querySelector('[data-countdown]'),
            statusText: root.querySelector('[data-status-text]'),
            badge: root.querySelector('[data-badge]'),
            lastMinuteKey: null,
            lastStateKey: null,
            isNext: false,
            isToday: false
        };
    }).filter(Boolean);

    function updateCard(card, target, remaining, isToday, isNext) {
        const { event, root, values } = card;
        const display = {
            days: pad(remaining.days),
            hours: pad(remaining.hours),
            minutes: pad(remaining.minutes),
            seconds: pad(remaining.seconds)
        };

        Object.keys(display).forEach((unit) => {
            if (values[unit] && values[unit].textContent !== display[unit]) {
                values[unit].textContent = display[unit];
            }
        });

        root.classList.toggle('is-next', isNext);
        root.classList.toggle('is-today', isToday);

        if (card.badge) {
            card.badge.hidden = !isNext;
        }

        if (card.statusText) {
            const status = isToday
                ? event.celebration
                : `Próxima fecha: ${event.shortDate} ${target.year}`;
            if (card.statusText.textContent !== status) {
                card.statusText.textContent = status;
            }
        }

        /* El aria-label se actualiza como máximo una vez por minuto para no
           saturar a los lectores de pantalla; los segundos son visuales. */
        let minuteKey;
        if (remaining.totalSeconds === 0) {
            minuteKey = `today|${target.timestamp}`;
        } else if (remaining.totalSeconds < 60) {
            minuteKey = `under-minute|${target.timestamp}`;
        } else {
            minuteKey = `${Math.ceil(remaining.totalSeconds / 60)}|${target.timestamp}`;
        }

        if (card.timer && card.lastMinuteKey !== minuteKey) {
            card.lastMinuteKey = minuteKey;
            card.timer.setAttribute('aria-label', buildAriaLabel(event, remaining));
        }
    }

    function renderCountdowns() {
        if (cards.length === 0) return;

        const nowMs = Date.now();
        const items = cards.map((card) => {
            const target = getOccurrence(card.event, nowMs);
            return { card, target, remaining: getRemaining(target.timestamp, nowMs) };
        });

        const nextItem = items
            .filter((item) => item.remaining.totalSeconds > 0)
            .sort((a, b) => a.target.timestamp - b.target.timestamp)[0] || null;

        const celebrations = [];
        const upcoming = [];

        items.forEach((item) => {
            const { card, target, remaining } = item;
            const isToday = remaining.totalSeconds === 0;
            const isNext = nextItem === item;

            updateCard(card, target, remaining, isToday, isNext);

            const stateKey = `${target.timestamp}|${isToday}|${isNext}`;
            if (hasRendered && stateKey !== card.lastStateKey) {
                if (isToday && !card.isToday) {
                    celebrations.push(card.event.celebration);
                } else if (isNext && !card.isNext) {
                    upcoming.push(`Próxima fecha: ${card.event.name}.`);
                }
            }

            card.lastStateKey = stateKey;
            card.isNext = isNext;
            card.isToday = isToday;
        });

        hasRendered = true;

        const announcements = celebrations.concat(upcoming);
        if (announcer && announcements.length > 0) {
            announcer.textContent = announcements.join(' ');
        }
    }

    let tickTimeout = null;

    function scheduleNextTick() {
        window.clearTimeout(tickTimeout);
        /* Se alinea con el cambio de segundo para evitar derivas acumuladas. */
        const delay = SECOND_MS - (Date.now() % SECOND_MS) + 20;
        tickTimeout = window.setTimeout(() => {
            renderCountdowns();
            scheduleNextTick();
        }, delay);
    }

    function startCountdowns() {
        if (cards.length === 0) return;

        renderCountdowns();
        scheduleNextTick();

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                window.clearTimeout(tickTimeout);
            } else {
                renderCountdowns();
                scheduleNextTick();
            }
        });

        window.addEventListener('pageshow', () => {
            renderCountdowns();
            scheduleNextTick();
        });
    }

    /* ----------------------------------------------------------------------
       Música de fondo
       - Intenta reproducirse automáticamente al cargar el sitio.
       - Si el navegador bloquea el autoplay, se activa con la primera
         interacción del usuario o con el botón de sonido.
       ---------------------------------------------------------------------- */

    function initAudio() {
        const audio = document.getElementById('background-audio');
        const toggle = document.getElementById('sound-toggle');
        if (!audio || !toggle) return;

        const label = toggle.querySelector('[data-sound-label]');
        const hint = document.getElementById('sound-hint');
        const VOLUME = 0.4;

        let errorTimer = null;
        let hasPlayed = false;
        let retryBound = false;

        audio.volume = VOLUME;

        function setUI(isPlaying) {
            toggle.setAttribute('aria-pressed', String(isPlaying));
            if (label) {
                if (isPlaying) {
                    label.textContent = 'Apagar música';
                } else {
                    label.textContent = hasPlayed ? 'Reactivar música' : 'Activar música';
                }
            }
            if (isPlaying && hint) {
                hint.hidden = true;
            }
        }

        function showHint() {
            if (hint) hint.hidden = false;
        }

        function hideHint() {
            if (hint) hint.hidden = true;
        }

        function announce(message) {
            if (!announcer) return;
            announcer.textContent = '';
            window.setTimeout(() => {
                announcer.textContent = message;
            }, 40);
        }

        function clearErrorState() {
            window.clearTimeout(errorTimer);
            delete toggle.dataset.state;
        }

        /* Se escuchan varios tipos de interacción porque cada navegador puede
           conceder la activación del usuario en un evento distinto. Los
           listeners se retiran cuando el audio ya está sonando de verdad. */
        const RETRY_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown'];

        function removeAutoplayRetry() {
            if (!retryBound) return;
            retryBound = false;
            RETRY_EVENTS.forEach((type) => {
                document.removeEventListener(type, retryOnInteraction, true);
            });
        }

        function retryOnInteraction(event) {
            /* El botón de sonido gestiona su propio clic. */
            if (event.target instanceof Node && toggle.contains(event.target)) return;

            if (audio.paused) {
                startAudio();
            }
        }

        function addAutoplayRetry() {
            if (retryBound) return;
            retryBound = true;
            RETRY_EVENTS.forEach((type) => {
                document.addEventListener(type, retryOnInteraction, { capture: true, passive: true });
            });
        }

        function showAudioError() {
            removeAutoplayRetry();
            hideHint();
            clearErrorState();
            setUI(false);
            toggle.dataset.state = 'error';
            if (label) label.textContent = 'No disponible';
            announce('No se pudo reproducir la música. Inténtalo de nuevo.');
            errorTimer = window.setTimeout(() => {
                delete toggle.dataset.state;
                setUI(!audio.paused);
            }, 2600);
        }

        function handleAutoplayBlocked() {
            setUI(false);
            if (!hasPlayed) {
                showHint();
                addAutoplayRetry();
            }
        }

        function startAudio() {
            clearErrorState();
            audio.volume = VOLUME;

            const playRequest = audio.play();
            if (playRequest && typeof playRequest.catch === 'function') {
                playRequest.catch((error) => {
                    /* Si el usuario pausa antes de que cargue, no es un error real. */
                    if (error && error.name === 'AbortError') return;

                    if (error && error.name === 'NotAllowedError') {
                        handleAutoplayBlocked();
                        return;
                    }

                    showAudioError();
                });
            }
        }

        toggle.addEventListener('click', () => {
            clearErrorState();

            if (audio.paused) {
                startAudio();
            } else {
                removeAutoplayRetry();
                hideHint();
                audio.pause();
            }
        });

        audio.addEventListener('playing', () => {
            hasPlayed = true;
            clearErrorState();
            hideHint();
            removeAutoplayRetry();
            setUI(true);
        });

        audio.addEventListener('pause', () => {
            if (toggle.dataset.state !== 'error') {
                setUI(false);
            }
        });

        audio.addEventListener('error', () => {
            if (toggle.getAttribute('aria-pressed') === 'true' || toggle.dataset.state === 'error') {
                showAudioError();
            }
        });

        /* Puede que el atributo autoplay ya haya iniciado la reproducción antes
           de que este script se ejecute; en ese caso el botón debe reflejarlo. */
        if (!audio.paused) {
            hasPlayed = true;
            clearErrorState();
            hideHint();
            removeAutoplayRetry();
            setUI(true);
        } else {
            setUI(false);
            /* Intento de reproducción automática al cargar el sitio. */
            startAudio();
        }
    }

    /* ----------------------------------------------------------------------
       Video de fondo (mejora progresiva)
       ---------------------------------------------------------------------- */

    function initAmbientVideo() {
        const video = document.getElementById('background-video');
        const backdrop = video ? video.closest('.backdrop') : null;
        if (!video || !backdrop) return;

        const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
        const saveData = Boolean(connection && connection.saveData);

        function stopVideo() {
            video.pause();
            backdrop.classList.remove('is-video-playing');
        }

        function startVideo() {
            if (motionQuery.matches || saveData || !video.paused) return;

            video.muted = true;
            const playRequest = video.play();
            if (playRequest && typeof playRequest.catch === 'function') {
                playRequest.catch(() => {
                    backdrop.classList.remove('is-video-playing');
                });
            }
        }

        video.addEventListener('playing', () => {
            backdrop.classList.add('is-video-playing');
        });

        video.addEventListener('pause', () => {
            backdrop.classList.remove('is-video-playing');
        });

        video.addEventListener('error', () => {
            backdrop.classList.remove('is-video-playing');
        });

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                video.pause();
            } else {
                startVideo();
            }
        });

        window.addEventListener('pageshow', startVideo);

        const handleMotionChange = () => {
            if (motionQuery.matches) {
                stopVideo();
            } else {
                startVideo();
            }
        };

        if (typeof motionQuery.addEventListener === 'function') {
            motionQuery.addEventListener('change', handleMotionChange);
        } else if (typeof motionQuery.addListener === 'function') {
            motionQuery.addListener(handleMotionChange);
        }

        startVideo();
    }

    /* ----------------------------------------------------------------------
       Inicio
       ---------------------------------------------------------------------- */

    function init() {
        startCountdowns();
        initAudio();
        initAmbientVideo();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
