#!/usr/bin/env python3
"""Voci del gioco: raccoglie le battute dalle missioni, le fa leggere al TTS locale di video-studio e scrive assets/audio.

Uso (dalla radice del progetto):
  VIDEO_STUDIO=<cartella video-studio> python3 tools/assets/build_voices.py <cartella di lavoro> [refs|lines|pack|list]
Senza passo li esegue tutti. Le battute gia' lette non si rifanno: per rigenerarne una basta cancellarne il wav.
Una battuta nuova o corretta senza file resta muta: il gioco mostra solo il testo.
"""
import glob, json, os, re, subprocess, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
OUT = os.path.join(ROOT, "assets", "audio")
VS = os.environ.get("VIDEO_STUDIO", "")
PROVA = "Questa città non dorme mai, e nemmeno noi. Controllate le uscite, tenete d'occhio la strada e aspettate il mio segnale."

# personaggio -> (descrizione della voce, tono delle battute)
CAST = {
    "rapporto": ("A cold elegant mature Italian woman, low alto voice, precise and restrained, intelligence briefing narrator", "calm, precise, ominous briefing"),
    "voss": ("A powerful sixty year old Italian woman, low husky aristocratic voice, icy authority, slow", "icy, controlled, authoritative"),
    "centralino": ("A focused thirty year old Italian man, clear warm baritone, mission control radio operator, quick and calm", "focused, brisk, mission control over radio"),
    "talpa": ("A nervous tired middle-aged Italian man, slightly hoarse tenor voice, anxious", "nervous, tired, low"),
    "kessler": ("An arrogant fifty year old Italian businessman, smooth deep voice, contemptuous", "arrogant, amused"),
    "okafor": ("A gentle intelligent Italian woman in her thirties, soft clear voice, worried", "worried, quiet"),
    "brenner": ("An exhausted bearded Italian worker, rough low male voice, frightened", "exhausted, scared"),
    "drenko": ("An old Italian mob enforcer, extremely deep bass male voice, slow, hoarse, quiet and threatening", "quiet, slow, menacing, deep bass"),
    "madre": ("A serene ethereal artificial intelligence, soft androgynous female voice, very calm, almost whispering, slow", "serene, slow, unsettlingly calm"),
    "capitano": ("A tough Italian police captain, loud commanding male voice, megaphone", "commanding, loud"),
    "reporter": ("A glamorous Italian female TV news anchor, bright polished voice", "polished television news, slightly confused"),
    "squadra_f": ("A composed young Italian woman soldier, low cool voice, professional", "short calm professional radio acknowledgement"),
    "squadra_m": ("A composed Italian male soldier, deep cool voice, professional", "short calm professional radio acknowledgement"),
    "guardia1": ("An aggressive Italian security guard, rough male voice, shouting", "shouting urgently in combat"),
    "guardia2": ("A young tense Italian male soldier, higher sharp voice, shouting", "shouting urgently in combat"),
    "agente": ("A stern Italian policeman, loud commanding male voice", "shouting a police order"),
    "citta": ("A cheerful synthetic Italian female public address announcer, artificial smile, airport voice", "cheerful public announcement"),
}
G = ("guardia1", "guardia2")
BARKS = {
    "f_move": (("squadra_f",), ["Ricevuto, mi muovo.", "In posizione tra poco.", "Va bene, andiamo."]),
    "m_move": (("squadra_m",), ["Ricevuto, mi muovo.", "In movimento.", "Va bene, andiamo."]),
    "f_attack": (("squadra_f",), ["Bersaglio agganciato.", "Ce l'ho nel mirino."]),
    "m_attack": (("squadra_m",), ["Bersaglio agganciato.", "Lo prendo io."]),
    "contact": (G, ["Eccoli! Intrusi!", "Contatto! Contatto!"]),
    "suppress": (G, ["Tenetegli giù la testa!", "Fuoco di copertura!"]),
    "flankL": (G, ["Giro da sinistra!"]),
    "flankR": (G, ["Passo da destra!"]),
    "assault": (G, ["Avanti, addosso!", "Dentro, dentro, dentro!"]),
    "overwatch": (G, ["Li tengo sotto tiro!"]),
    "lost": (G, ["Dove sono finiti?", "Li ho persi!"]),
    "down": (G, ["Uomo a terra!", "Ne abbiamo perso uno!"]),
    "nade": (G, ["Granata! Via, via!"]),
    "body": (G, ["C'è un corpo, qui!"]),
    "radio": (G, ["Centrale, servono rinforzi!"]),
    "noise": (G, ["Che cos'era quel rumore?"]),
    "clear": (G, ["Qui non c'è nessuno."]),
    "police": (("agente",), ["Fermo! Polizia!", "Ultimo avviso!"]),
    "drop": (("agente",), ["Getta quell'arma!", "Metti giù l'arma, subito!"]),
    "pa": (("citta",), ["Il Consorzio vi ricorda che la felicità è un servizio in abbonamento.", "Cittadini, il vostro impianto ha bisogno di voi. Aggiornatelo oggi.",
                        "La qualità dell'aria è accettabile. Respirate con moderazione.", "Segnalate chi non sorride. Riceverete un buono sconto."]),
    "pa_alarm": (("citta",), ["Attenzione. Disordini in corso. Restate in casa e sorridete.", "Attenzione. Le forze dell'ordine stanno lavorando per voi. Non guardate."]),
}


def key(who, text):  # FNV-1a, uguale a voiceKey() in js/audio.js
    h = 2166136261
    for c in f"{who}|{text}".lower().encode():
        h = ((h ^ c) * 16777619) & 0xFFFFFFFF
    s = ""
    while True:
        h, r = divmod(h, 36)
        s = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + s
        if not h:
            return s


def voice_of(who):
    w = who.lower()
    return next((k for k in CAST if k in w), None)


def lines():
    out = {}

    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == "dialog":
                    for ln in v:
                        if isinstance(ln, list):
                            out[key(ln[0], ln[1])] = (ln[0], ln[1])
                else:
                    walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    for d in sorted(glob.glob(os.path.join(ROOT, "missions", "[0-9]*"))):
        m = json.load(open(os.path.join(d, "mission.json"), encoding="utf-8"))
        walk(m)
        out[key("Rapporto", m["briefing"])] = ("Rapporto", m["briefing"])
        if m.get("script"):
            src = open(os.path.join(d, m["script"]), encoding="utf-8").read()
            for who, _, text in re.findall(r"\[\s*'([^']+)',\s*(')((?:[^'\\]|\\.)*)'", src):
                text = text.replace("\\'", "'")
                if voice_of(who):
                    out[key(who, text)] = (who, text)
    epi = open(os.path.join(ROOT, "js", "screens.js"), encoding="utf-8").read().split("const EPILOGO", 1)[1].split("};", 1)[0]
    for text in re.findall(r": '([^']+)'", epi):
        out[key("Rapporto", text)] = ("Rapporto", text)
    return {k: v for k, v in out.items() if voice_of(v[0]) and len(v[1].strip("… .")) > 1}


def vs(*a):
    subprocess.run([os.path.join(VS, "vs"), *a], cwd=VS, check=True)


def refs(W):
    for n, (design, _) in CAST.items():
        d = os.path.join(W, "ref", n)
        if not os.path.exists(os.path.join(d, "take1.wav")):
            vs("tts", PROVA, "--design", design, "--takes", "2", "--lang", "it", "-o", d)


def say(W, name, items, takes):
    """items: [(id, voce, testo)] -> W/wav/<id>.wav"""
    dst = os.path.join(W, "wav")
    os.makedirs(dst, exist_ok=True)
    items = [q for q in items if not os.path.exists(os.path.join(dst, q[0] + ".wav"))]
    if not items:
        return
    d = os.path.join(W, name)
    os.makedirs(d, exist_ok=True)
    js = os.path.join(d, "copione.json")
    pick = json.load(open(os.path.join(W, "ref", "scelte.json"))) if os.path.exists(os.path.join(W, "ref", "scelte.json")) else {}
    json.dump([{"text": t.replace("\n", " ").replace("’", "'").replace("«", "").replace("»", ""), "voice": os.path.join(W, "ref", v, f"take{pick.get(v, 1)}.wav"),
                "mood": CAST[v][1], "lang": "it"} for _, v, t in items], open(js, "w"), ensure_ascii=False, indent=1)
    vs("tts", "--script", js, "--takes", str(takes), "-o", d)
    for i, (k, _, _) in enumerate(items):
        os.replace(os.path.join(d, f"{i + 1:03d}.wav"), os.path.join(dst, k + ".wav"))


def barks():
    return [(f"{k}_{i}{'ab'[j] if len(vv) > 1 else ''}", v, t) for k, (vv, tt) in BARKS.items() for i, t in enumerate(tt) for j, v in enumerate(vv)]


FX = {
    "drenko": "asetrate=48000*0.84,aresample=48000,atempo=1.12,",
    "madre": "asplit=3[a][b][c];[b]asetrate=48000*0.94,aresample=48000,atempo=1.0638,adelay=18[b1];[c]asetrate=48000*1.06,aresample=48000,atempo=0.9434,adelay=34[c1];[a][b1][c1]amix=3:normalize=0,aecho=0.8:0.7:90|170:0.3|0.2,",
    "citta": "highpass=f=350,lowpass=f=4200,aecho=0.8:0.6:210|430:0.35|0.2,",
    "capitano": "highpass=f=400,lowpass=f=3400,aecho=0.8:0.5:120:0.25,",
}


def pack(W):
    L = lines()
    for sub in ("voice", "bark"):
        os.makedirs(os.path.join(OUT, sub), exist_ok=True)

    def enc(src, dst, v):
        f = FX.get(v, "") + "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,loudnorm=I=-17:TP=-1.5:LRA=9"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-filter_complex", f, "-ar", "32000", "-ac", "1", "-c:a", "aac", "-b:a", "56k", "-movflags", "+faststart", dst], check=True)

    man = {"music": {}, "voice": {}, "bark": {}, "live": ["Madre", "Rapporto"]}
    for t in sorted(glob.glob(os.path.join(OUT, "music", "*.m4a"))):
        n = os.path.basename(t)
        man["music"].setdefault(n.rstrip("a4m.").rstrip("0123456789"), []).append("music/" + n)
    for k, (who, _) in L.items():
        src = os.path.join(W, "wav", k + ".wav")
        if os.path.exists(src):
            enc(src, os.path.join(OUT, "voice", k + ".m4a"), voice_of(who))
            man["voice"][k] = 1
    for k, v, _ in barks():
        src = os.path.join(W, "wav", k + ".wav")
        if os.path.exists(src):
            enc(src, os.path.join(OUT, "bark", k + ".m4a"), v)
            man["bark"].setdefault(k.rsplit("_", 1)[0], []).append(k)
    for f in glob.glob(os.path.join(OUT, "voice", "*.m4a")):
        if os.path.basename(f)[:-4] not in man["voice"]:
            os.remove(f)  # battute non piu' usate
    json.dump(man, open(os.path.join(OUT, "manifest.json"), "w"), indent=1, sort_keys=True)
    print(len(man["voice"]), "battute,", sum(map(len, man["bark"].values())), "grida, musica:", man["music"])


W = os.path.abspath(sys.argv[1])
step = sys.argv[2] if len(sys.argv) > 2 else ""
if step == "list":
    L = lines()
    for k, (w, t) in L.items():
        print(k, w, "|", t[:90].replace("\n", " "))
    print(len(L), "battute,", sum(len(t) for _, t in L.values()), "caratteri,", len(barks()), "grida")
if step in ("", "refs"):
    refs(W)
if step in ("", "lines"):
    say(W, "grida", barks(), 3)
    say(W, "battute", [(k, voice_of(w), t) for k, (w, t) in lines().items()], 2)
if step in ("", "pack"):
    pack(W)
