const cards = document.querySelectorAll('.card');
const stopAllBtn = document.getElementById('stop-all-btn');
const statusEl = document.getElementById('status-message');
const loopBtn = document.getElementById('loop-btn');
const muteBtn = document.getElementById('mute-btn');
const volumeSlider = document.getElementById('volume-slider');
const volumeValue = document.getElementById('volume-value');
const progressBar = document.getElementById('progress-bar');
const currentTimeEl = document.getElementById('current-time');
const durationTimeEl = document.getElementById('duration-time');

const soundConfig = {
    guitar: { src: 'sounds/guitar.mp3', label: 'Guitar' },
    piano: { src: 'sounds/piano.mp3', label: 'Piano' },
    ukulele: { src: 'sounds/ukulele.mp3', label: 'Ukulele' },
    harmonium: { src: 'sounds/harmonium.mp3', label: 'Harmonium' }
};

let masterVolume = 0.85;
let isMuted = false;
let isLooping = false;
let fadeInterval = null;
let isSeeking = false;

const audioPlayers = {};
Object.entries(soundConfig).forEach(([key, config]) => {
    const audio = new Audio(config.src);
    audio.preload = 'auto';
    audio.volume = masterVolume;
    audioPlayers[key] = audio;
});

let currentAudio = null;
let currentCard = null;
let currentInstrument = null;

function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function resetProgressUI() {
    if (progressBar) progressBar.value = 0;
    if (currentTimeEl) currentTimeEl.textContent = '0:00';
    if (durationTimeEl) durationTimeEl.textContent = '0:00';
}

function updateProgressUI(audio) {
    if (!audio || isSeeking) return;
    const current = audio.currentTime || 0;
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;

    if (currentTimeEl) currentTimeEl.textContent = formatTime(current);
    if (durationTimeEl) durationTimeEl.textContent = formatTime(duration);

    if (progressBar) {
        progressBar.value = duration > 0 ? (current / duration) * 100 : 0;
    }
}

function setStatus(message, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.style.color = isError ? '#9F2B25' : '#3F3F46';
}

function getEffectiveVolume() {
    return isMuted ? 0 : masterVolume;
}

function applyVolumeToAll() {
    const vol = getEffectiveVolume();
    Object.values(audioPlayers).forEach(audio => {
        audio.volume = vol;
    });
    if (muteBtn) {
        muteBtn.textContent = (isMuted || masterVolume === 0) ? '🔇' : (masterVolume < 0.5 ? '🔉' : '🔊');
    }
    if (volumeValue) {
        volumeValue.textContent = `${Math.round(vol * 100)}%`;
    }
}

function clearFade() {
    if (fadeInterval) {
        clearInterval(fadeInterval);
        fadeInterval = null;
    }
}

function stopCurrentSound(showStoppedMessage = false, smooth = true) {
    clearFade();

    const audioToStop = currentAudio;
    const cardToReset = currentCard;

    currentAudio = null;
    currentCard = null;
    currentInstrument = null;

    if (cardToReset) {
        cardToReset.classList.remove('playing');
    }

    resetProgressUI();

    if (showStoppedMessage) {
        setStatus('Sound stopped.');
    } else {
        setStatus('');
    }

    if (!audioToStop) return;

    if (!smooth || audioToStop.paused || audioToStop.volume === 0) {
        audioToStop.pause();
        audioToStop.currentTime = 0;
        audioToStop.volume = getEffectiveVolume();
        return;
    }

    const startVol = audioToStop.volume;
    const steps = 8;
    let step = 0;

    fadeInterval = setInterval(() => {
        step++;
        const nextVol = Math.max(0, startVol * (1 - step / steps));
        audioToStop.volume = nextVol;

        if (step >= steps) {
            clearFade();
            audioToStop.pause();
            audioToStop.currentTime = 0;
            audioToStop.volume = getEffectiveVolume();
        }
    }, 25);
}

Object.values(audioPlayers).forEach(audio => {
    audio.addEventListener('loadedmetadata', () => {
        if (currentAudio === audio) {
            updateProgressUI(audio);
        }
    });

    audio.addEventListener('timeupdate', () => {
        if (currentAudio === audio) {
            updateProgressUI(audio);
        }
    });
});

function toggleInstrument(instrument) {
    const config = soundConfig[instrument];
    const card = document.querySelector(`.card[data-instrument="${instrument}"]`);
    const audio = audioPlayers[instrument];

    if (!config || !card || !audio) return;

    if (currentInstrument === instrument && !audio.paused) {
        stopCurrentSound(true, true);
        return;
    }

    stopCurrentSound(false, false);

    audio.currentTime = 0;
    audio.loop = isLooping;
    audio.volume = getEffectiveVolume();

    currentAudio = audio;
    currentCard = card;
    currentInstrument = instrument;

    card.classList.add('playing');
    updateProgressUI(audio);
    setStatus(`Playing: ${config.label}${isLooping ? ' (Loop On)' : ''}`);

    audio.play().catch(() => {
        setStatus(`Could not load "${config.src}". Please check the sounds folder.`, true);
        stopCurrentSound(false, false);
    });

    audio.onended = () => {
        if (!isLooping && currentAudio === audio) {
            stopCurrentSound(false, false);
        }
    };
}

if (progressBar) {
    progressBar.addEventListener('input', () => {
        isSeeking = true;
        if (currentAudio && Number.isFinite(currentAudio.duration) && currentAudio.duration > 0) {
            const previewTime = (Number(progressBar.value) / 100) * currentAudio.duration;
            if (currentTimeEl) currentTimeEl.textContent = formatTime(previewTime);
        }
    });

    progressBar.addEventListener('change', () => {
        if (currentAudio && Number.isFinite(currentAudio.duration) && currentAudio.duration > 0) {
            currentAudio.currentTime = (Number(progressBar.value) / 100) * currentAudio.duration;
        }
        isSeeking = false;
    });
}

function toggleLoop() {
    isLooping = !isLooping;
    if (currentAudio) {
        currentAudio.loop = isLooping;
    }
    if (loopBtn) {
        loopBtn.classList.toggle('active', isLooping);
        loopBtn.setAttribute('aria-pressed', String(isLooping));
        loopBtn.textContent = isLooping ? 'Loop: On' : 'Loop';
    }
    if (currentInstrument) {
        setStatus(`Playing: ${soundConfig[currentInstrument].label}${isLooping ? ' (Loop On)' : ''}`);
    }
}

function toggleMute() {
    isMuted = !isMuted;
    applyVolumeToAll();
}

cards.forEach(card => {
    card.addEventListener('click', () => {
        toggleInstrument(card.getAttribute('data-instrument'));
    });
});

if (stopAllBtn) {
    stopAllBtn.addEventListener('click', () => stopCurrentSound(true, true));
}

if (loopBtn) {
    loopBtn.addEventListener('click', toggleLoop);
}

if (muteBtn) {
    muteBtn.addEventListener('click', toggleMute);
}

if (volumeSlider) {
    volumeSlider.addEventListener('input', (e) => {
        masterVolume = Number(e.target.value) / 100;
        if (masterVolume > 0 && isMuted) {
            isMuted = false;
        }
        applyVolumeToAll();
    });
}

const keyMap = { '1': 'guitar', '2': 'piano', '3': 'ukulele', '4': 'harmonium' };

document.addEventListener('keydown', (event) => {
    const tagName = document.activeElement?.tagName;
    if (tagName === 'INPUT' || tagName === 'TEXTAREA') return;

    const key = event.key.toLowerCase();

    if (event.key === 'Escape') {
        stopCurrentSound(true, true);
        return;
    }
    if (key === 'l') {
        toggleLoop();
        return;
    }
    if (key === 'm') {
        toggleMute();
        return;
    }
    if (keyMap[event.key]) {
        event.preventDefault();
        toggleInstrument(keyMap[event.key]);
    }
});

applyVolumeToAll();
resetProgressUI();