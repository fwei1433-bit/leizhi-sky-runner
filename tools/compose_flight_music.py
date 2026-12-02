"""Render the four original boss scores. Requires Python and NumPy."""
from pathlib import Path
import wave
import numpy as np

RATE = 22050
TAU = 2 * np.pi
OUT = Path(__file__).resolve().parents[1] / "assets"


class Score:
    def __init__(self, tempo, beats, bars, seed):
        self.beat = 60 / tempo
        self.beats = beats
        self.bars = bars
        self.mix = np.zeros((round(self.beat * beats * bars * RATE), 2))
        self.rng = np.random.default_rng(seed)

    def record(self, beat, mono, pan):
        i = round(beat * self.beat * RATE) % len(self.mix)
        audio = mono[:, None] * np.sqrt(np.array([1-pan, 1+pan]) / 2)
        n = min(len(mono), len(self.mix)-i)
        self.mix[i:i+n] += audio[:n]
        if n < len(audio):
            self.mix[:len(audio)-n] += audio[n:]

    def note(self, beat, midi, beats, voice, level, pan=0):
        dur = beats * self.beat
        t = np.arange(round(dur * RATE)) / RATE
        f = 440 * 2 ** ((midi-69)/12)
        p = TAU*f*t + 0.11*np.sin(TAU*5.2*t)*np.minimum(1,t*3)
        attack, release = 0.008, min(0.12,dur*0.4)
        if voice == "celesta":
            a = np.sin(p+2.1*np.exp(-t*9)*np.sin(p*2.01))*np.exp(-t*4)
            a += 0.25*np.sin(p*3.93)*np.exp(-t*7)
        elif voice == "pluck":
            a = (np.sin(p)+0.48*np.sin(2*p)+0.24*np.sin(3*p))*np.exp(-t*7)
        elif voice == "reed":
            a = np.sin(p + (0.41+2.9*np.exp(-t*12))*np.sin(2*p))
            a += 0.25*np.sin(3.005*p)*np.exp(-t*3)
        elif voice == "bass":
            a = np.tanh(1.45*(np.sin(p)+0.3*np.sin(2*p)))*np.exp(-t*2.1)
        elif voice == "horn":
            attack,release=0.059, min(dur/2,0.22)
            a = np.tanh(1.6*(np.sin(p)+0.67*np.sin(2*p)+0.27*np.sin(3.006*p)))
            a += 0.27*np.sin(1.004*p)
        elif voice == "strings":
            attack, release = min(0.35,dur*0.35), min(0.39,dur*0.4)
            a = sum((np.sin(p*h)+0.55*np.sin(p*h*1.0035))/(h**1.38) for h in range(1,7))
            a *= 0.87+0.13*np.sin(TAU*3.8*t)
        else:  # rounded vowel with a softly changing formant
            attack, release = min(0.42,dur*0.4), min(0.51,dur*0.45)
            a = sum(np.sin(p*h+0.14*np.sin(TAU*4.3*t)) *
                    (0.85*np.exp(-((f*h-670)/240)**2)+0.7/h) for h in range(1,8))
        env = np.minimum(1,t/attack)*np.minimum(1,(dur-t)/release)
        self.record(beat,a*env*level,pan)

    def drum(self, beat, kind, level, pan=0):
        dur = {"kick":0.32,"snare":0.23,"hat":0.10,"tom":0.46,"ride":0.52,"lowtom":0.56}[kind]
        t = np.arange(round(dur*RATE))/RATE
        noise = self.rng.normal(0,0.57,len(t))
        if kind in ("hat","ride"):
            bright = noise-np.roll(noise,1)
            a = (0.7*bright+0.15*np.sin(TAU*4331*t))*np.exp(-t*(62 if kind=="hat" else 11))
        elif kind == "snare":
            a = (0.78*noise+0.38*np.sin(TAU*184*t))*np.exp(-t*19)
        else:
            f,drop = {"kick":(44,4.1),"tom":(97,1.8),"lowtom":(61,2.9)}[kind]
            a = np.sin(TAU*(f*t+drop*(1-np.exp(-24*t))))*np.exp(-t*(15 if kind=="kick" else 8))
            a += 0.25*noise*np.exp(-t*78)
        self.record(beat, a*np.minimum(1,t/0.002)*level,pan)

    def finish(self, name, echoes):
        dry = self.mix.copy()
        for seconds, gain in echoes:
            self.mix += gain*np.roll(dry[:,::-1],round(seconds*RATE),axis=0)
        audio = np.tanh(self.mix*1.35)
        # Keep the attack cues audible and match overall loudness between arrangements.
        gain = min(0.89/np.max(np.abs(audio)),0.185/np.sqrt(np.mean(audio**2)))
        pcm = np.rint(audio*gain*32767).astype("<i2")
        with wave.open(str(OUT/f"music-{name}.wav"),"wb") as out:
            out.setparams((2,2,RATE,0,"NONE","not compressed"))
            out.writeframes(pcm.tobytes())
        print(name,round(len(audio)/RATE,2),"seconds")


def prism():
    s=Score(132,4,16,5)
    for bar in range(s.bars):
        at=4*bar; root=[50,46,53,48,50,53,55,48][bar%8]
        # Bell calls are answered a fifth away and on the opposite stereo side.
        line=[0,7,12,14,15,12,7,3] if bar%4<2 else [10,7,3,0,7,10,12,7]
        for i,interval in enumerate(line):
            s.note(at+i/2,root+12+interval,1.1,"celesta",0.18 if i%2==0 else 0.10,(-1)**i*0.54)
        for i,iv in enumerate([0,7,15]):
            s.note(at,root+iv,3.85,"strings",0.033,[-0.7,0.63,0.18][i])
        for i in ([0,2] if bar in (0,8,9) else [0,1.5,2,3.25]):
            s.drum(at+i,"kick",0.34); s.note(at+i+0.12,root-12,0.68,"bass",0.24)
        if bar%8>=2:
            for i in [1,3]: s.drum(at+i,"snare",0.21)
            for i in [0.5,1.5,2.5,3.5]: s.drum(at+i,"hat",0.1,0.38)
        if bar>=10: s.note(at+2.75,root+19,0.95,"pluck",0.13,-0.4)
    s.finish("laser",[(0.23,0.19),(0.455,0.10),(0.080,0.07)])


def missile():
    s=Score(151,4,20,10)
    for bar in range(s.bars):
        at=bar*4; root=[43,43,46,41,43,48,44,41][bar%8]
        sparse=bar in (0,1,12,13)
        for i in [0,1.75,2.5] if sparse else [0,0.75,1.75,2.5,3.25]:
            s.drum(at+i,"kick",0.49)
            s.note(at+i+0.08,root-7 if i==3.25 else root-12,0.49,"bass",0.36)
        for i in [1,3]: s.drum(at+i,"snare",0.39)
        if not sparse:
            for i in [1.48,2.78,3.76]: s.drum(at+i,"snare",0.092,-0.28)
        for i in range(8): s.drum(at+i/2+(0.035 if i%2 else 0),"hat",0.09+0.067*(i%2),(-1)**i*0.46)
        calls = [(0.25,7),(0.75,7),(1.5,10),(2.75,6)] if bar%2==0 else [(0,3),(1.25,0),(2,7),(3.5,1)]
        for pos,iv in calls:
            s.note(at+pos,root+12+iv,0.39 if pos<2 else 0.67,"reed",0.18,-0.21)
        if bar%4==3:
            for i,iv in enumerate([10,8,7,3]): s.note(at+3+i/4,root+24+iv,0.27,"pluck",0.15,i/5-0.3)
    s.finish("missile",[(0.078,0.13),(0.197,0.081)])


def ram():
    # Two heavy accents per bar of six eighth notes, with alternating floor toms.
    s=Score(168,6,16,15)
    for bar in range(s.bars):
        at=bar*6; root=[40,40,43,38,40,45,43,38][bar%8]
        for i in [0,3]:
            s.drum(at+i,"lowtom",0.62,-0.18); s.drum(at+i,"kick",0.40)
            s.note(at+i,root-12,2.3,"bass",0.24)
        for i in ([2,5] if bar%4<2 else [1.5,2,4.5,5]):
            s.drum(at+i,"tom",0.33,0.34 if i<3 else -0.36)
        for i,iv,d in ([(0,0,1.8),(3,7,1.2),(5,3,0.8)] if bar%2==0 else [(0,3,1),(1.5,5,1),(3,0,2.6)]):
            s.note(at+i,root+iv,d,"horn",0.21,-0.27)
            if bar>=4: s.note(at+i+0.045,root+iv+7,d,"horn",0.10,0.46)
        if bar%4==3: s.drum(at+5.5,"ride",0.23,0.52)
        if 8<=bar<=11:
            for i in range(6): s.note(at+i,root+12+[0,7,3][i%3],0.67,"strings",0.14,0.35)
    s.finish("ram",[(0.064,0.17),(0.134,0.13),(0.267,0.09)])


def carrier():
    s=Score(90,3,20,20)
    roots=[46,41,43,39,46,44,39,41,43,41]
    for bar in range(s.bars):
        at=bar*3; root=roots[bar%10]
        for i,iv in enumerate([0,7,15 if bar%5!=4 else 14]):
            s.note(at+i*0.06,root+iv,3.4,"choir",0.08,[-0.62,0.52,0.1][i])
        line=[[7,10],[12,7],[5,3],[0,7],[5,2]][bar%5]
        s.note(at,root+12+line[0],1.88,"strings",0.21,-0.30)
        s.note(at+1.85,root+12+line[1],1.25,"strings",0.17,0.23)
        s.note(at,root-12,2.7,"horn",0.15,-0.07)
        if bar%2==0 or bar>=12: s.drum(at,"lowtom",0.43)
        if 4<=bar<10 or bar>=14:
            for i in [0.5,1.5,2.5]: s.note(at+i,root+12+[0,3,7][int(i)],0.82,"pluck",0.14,0.61)
        if bar%5==4:
            s.drum(at+2.25,"tom",0.28,-0.37); s.drum(at+2.75,"ride",0.18,0.4)
    s.finish("carrier",[(0.067,0.13),(0.145,0.14),(0.291,0.13),(0.492,0.08)])


if __name__ == "__main__":
    prism()
    missile()
    ram()
    carrier()
