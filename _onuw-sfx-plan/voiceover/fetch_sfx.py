# -*- coding: utf-8 -*-
"""从 freesound 公开页面抓取预览 mp3（CC0 素材），存到 sfx-src/。
   用法: python fetch_sfx.py            # 抓全部
         python fetch_sfx.py burp       # 只抓某个 id
"""
import os, re, sys, json, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'sfx-src')
os.makedirs(SRC, exist_ok=True)
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

# id -> (freesound 页面, 作者, 说明)
SOUNDS = {
    'burp':      ('https://freesound.org/people/Breviceps/sounds/444496/', 'Breviceps', 'Burp! (CC0)'),
    'wolf_howl': ('https://freesound.org/s/398430/', 'NaturesTemper', 'Wolf howl (CC0)'),
    'yawn':      ('https://freesound.org/people/OwlStorm/sounds/151240/', 'OwlStorm', 'Yawn 1 (CC0)'),
    'snore':     ('https://freesound.org/people/cmilo1269/sounds/491961/', 'cmilo1269', 'Snoring.wav old man (CC0)'),
    'bubbling':  ('https://freesound.org/people/Qvantor/sounds/882271', 'Qvantor', 'Bubbling Cauldron Boiling (CC0)'),
    'bubbling2': ('https://freesound.org/people/mattfinarelli/sounds/533147/', 'mattfinarelli', 'Bubbling (CC0)'),
    'dog_bark':  ('https://freesound.org/people/qubodup/sounds/813120/', 'qubodup', 'Tiny Dog Bark (CC0 derived)'),
    'gun_cock':  ('https://freesound.org/s/233320', 'ngphil22', 'Pistol slide release (CC0)'),
    'growl':     ('https://freesound.org/people/newagesoup/sounds/338674/', 'newagesoup', 'wolf-growl.wav (CC0)'),
    'whistle':   ('https://freesound.org/people/joedeshon/sounds/78508/', 'joedeshon', 'referee_whistle_01.wav (CC0)'),
    'ding':      ('https://freesound.org/people/gristi/sounds/562199/', 'gristi', 'snd_small_object_hit.wav glassy ping (CC0)'),
    'whoosh':    ('https://freesound.org/people/swidmark/sounds/171321/', 'swidmark', 'Fast Swoosh.wav (CC0)'),
    'card_swipe':('https://freesound.org/people/Magnesus/sounds/749323/', 'Magnesus', 'Using playing cards (CC0)'),
    'hm_yes':    ('https://freesound.org/s/275808', 'GotSka81', 'Hmmmm! (Male) approving (CC0)'),
    'hm_f':      ('https://freesound.org/s/874439', 'Sadiquecat & Mom', 'Hmm (pensif) older female (CC0)'),
    'hm_m':      ('https://freesound.org/people/Sadiquecat/sounds/801369', 'Sadiquecat', 'Flirty - Hum humm (CC0)'),
    'hm_think':  ('https://freesound.org/people/dan2008ds/sounds/165011/flag/', 'DAN2008', 'hmmmm thinking (CC0)'),
    'huh':       ('https://www.freesound.org/people/Sadiquecat/sounds/812296/', 'Sadiquecat', 'Huh 1 mid-20s male confused (CC0)'),
    'hmph':      ('https://freesound.org/people/Sadiquecat/sounds/800994/', 'Sadiquecat', 'Annoyed - Humph (CC0)'),
    'hey':       ('https://freesound.org/s/818146', 'Sadiquecat', 'Greetings - Hey (CC0)'),
    'ahh':       ('https://freesound.org/s/812302', 'Sadiquecat', 'Frustrated Ahhh 1 (CC0)'),
    'ugh':       ('https://freesound.org/people/brookmorgan/sounds/189565/', 'brookmorgan', 'ugh (male) (CC0)'),
    'laugh_m':   ('https://freesound.org/people/egomassive/sounds/536811/', 'egomassive', "LaughM.ogg man's hearty laugh (CC0)"),
    'giggle':    ('https://www.freesound.org/people/lmbubec/sounds/119450/downloaders/', 'lmbubec', 'Girl Laugh.wav short giggle (CC0)'),
    'blanket':   ('https://freesound.org/people/OwlStorm/sounds/320137/', 'OwlStorm', 'Blanket Movement 1 (CC0)'),
    'sniff':     ('https://freesound.org/people/Breviceps/sounds/445975', 'Breviceps', 'Sniffing / Snuffle / Nose sound (CC0)'),
    'latch':     ('https://freesound.org/s/579077', 'paulfabb', 'Door Lock.wav (CC0)'),
    'clap':      ('https://freesound.org/people/G.M_Isaac/sounds/860150/', 'G.M_Isaac', 'Single Clap (CC0)'),
    'click':     ('https://freesound.org/people/Rvgerxini/sounds/476017', 'Rvgerxini', 'Press with clicks.mp3 (CC0)'),
    'pot_clank': ('https://freesound.org/people/jashstudios/sounds/184343/', 'jashstudios', 'Metal Clang (CC0)'),
    'wood_tiles':('https://www.freesound.org/people/CHallSmith/sounds/870888', 'CHallSmith', 'Wooden Board & Pieces Fall (CC0)'),
    'jingle':    ('https://freesound.org/people/Reitanna/sounds/323731', 'Reitanna', 'tiny bell3.wav (CC0)'),
    'stamp':     ('https://freesound.org/people/Reitanna/sounds/323725/', 'Reitanna', 'thunk.wav (CC0)'),
    'gasp':      ('https://freesound.org/people/Drkvixn91/sounds/318078/', 'Drkvixn91', 'Whimper_Gasp_1_Female (CC0)'),
    'marbles':   ('https://www.freesound.org/people/LiezelDippenaar/sounds/707546/', 'LiezelDippenaar', 'Marbles rolling on wooden floor (CC0)'),
    'door_creak':('https://freesound.org/people/Rudmer_Rotteveel/sounds/590947/', 'Rudmer_Rotteveel', 'Creaky Door Slow 01 (CC0)'),
    'keyboard':  ('https://freesound.org/people/snapssound/sounds/535544/', 'snapssound', 'Keyboard keys_type_fast.wav (CC0)'),
    'clown_laugh':('https://freesound.org/people/alexisrivera3d/sounds/808419', 'alexisrivera3d', 'Clown Laugh 03 evil clown laugh (CC0)'),
    'shotgun':   ('https://freesound.org/people/Krovi/sounds/613801', 'Krovi', 'Shotgun Rack Sample.wav (CC0)'),
    'yawn_m1':   ('https://www.freesound.org/people/jyoung20/sounds/125419/', 'jyoung20', 'Man Yawning.wav after waking up long yawn (CC0?)'),
    'yawn_m2':   ('https://freesound.org/s/326935/', 'BuddyGuyTrask', 'One Yawn.wav male waking up (CC0?)'),
    'yawn_m3':   ('https://freesound.org/people/georgisound/sounds/369298/', 'georgisound', 'Man_Yawning.wav vocal yawn (CC0?)'),
    'yawn_f1':   ('https://freesound.org/people/biawinter/sounds/408091/', 'biawinter', 'Yawn stretching woman just woken up (CC0?)'),
    'yawn_f2':   ('https://www.freesound.org/people/karinalarasart/sounds/440922/', 'karinalarasart', 'A Yawn tired yawn female (CC0?)'),
    'yawn_f3':   ('https://freesound.org/people/221097/sounds/654270/', '221097', 'Woman Yawning.wav variations short/long/loud (CC0?)'),
    'yawn_f4':   ('https://freesound.org/people/pjboyd/sounds/180622/', 'pjboyd', 'VocalPB.wav voice of a female yawning (CC0)'),
    'yawn_f5':   ('https://freesound.org/people/thatkellytrna/sounds/425783/', 'thatkellytrna', 'Yawn.wav a woman exhausted yawns (CC0)'),
    'yawn_f6':   ('https://freesound.org/people/Windwalk_Entertainment/sounds/564231/', 'Windwalk_Entertainment', 'Yawn/Yawning 2.9s (CC0)'),
    'yawn_f7':   ('https://freesound.org/people/CyWeb/sounds/672450/', 'CyWeb', 'Yawn / Baillements two yawns (CC0)'),
}

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    return urllib.request.urlopen(req, timeout=30).read()

meta_path = os.path.join(HERE, 'sfx-src.json')
meta = json.load(open(meta_path, encoding='utf-8')) if os.path.exists(meta_path) else {}
only = [a for a in sys.argv[1:] if not a.startswith('-')]
for sid, (page, author, desc) in SOUNDS.items():
    if only and sid not in only:
        continue
    out = os.path.join(SRC, sid + '.mp3')
    try:
        html = get(page).decode('utf-8', 'ignore')
        title = (re.search(r'<title>([^<]*)', html) or [None, ''])[1]
        cc0 = ('Creative Commons 0' in html) or ('CC0' in html)
        urls = sorted(set(re.findall(r'https://cdn\.freesound\.org/previews/[^"\'<> ]*-hq\.mp3', html)))
        if not urls:
            print(f'  {sid}: NO preview url | {title[:50]}')
            continue
        data = get(urls[0])
        open(out, 'wb').write(data)
        meta[sid] = {'file': sid + '.mp3', 'page': page, 'author': author, 'desc': desc,
                     'title': title.split('-', 2)[-1].strip() if title else '', 'bytes': len(data), 'cc0_on_page': cc0}
        print(f'  {sid}: {len(data)//1024}KB cc0={cc0} | {title[:60]}')
    except Exception as e:
        print(f'  {sid}: FAIL {e}')
json.dump(meta, open(meta_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
