# name, params, clip (ara clip id or custom pose), time fraction
B=dict(african=0,asian=1,caucasian=0,seed=1,eyes='darkbrown',rig='game',restPose='A',faceShapes=False,teeth='teeth_base',detail='medium',outfit='none',hairColor='#15110f',hairTint='#ffffff')
def P(name,clip,t=.3,**k):
    d=dict(B); d.update(k); d['name']=name; return dict(name=name,clip=clip,t=t,params=d)
def S(p,c,c2=None):
    r=dict(pattern=p,color=c)
    if c2: r['color2']=c2
    return r
PEOPLE=[
 P('tourist_f','take_picture',.4,gender=0,ageYears=28,weight=.45,height=.55,skin='young_asian_female',hair='long01',top='camp_shirt',bottom='cargo_shorts',shoes='sneakers',garmentStyles={'camp_shirt':S('tropical','#2f7d86','#e9d8a6'),'cargo_shorts':S('denim','#6f8fb0')},seed=11,makeup=.3),
 P('texting_m','texting',.5,gender=1,ageYears=24,weight=.42,muscle=.45,height=.6,skin='young_asian_male',hair='short02',top='oversized_tee',bottom='baggy_jeans',shoes='sneakers',garmentStyles={'oversized_tee':S('jersey','#1d1f24'),'baggy_jeans':S('denim','#33465f')},seed=12),
 P('uncle','look_around',.2,gender=1,ageYears=66,weight=.66,muscle=.35,height=.35,skin='old_asian_male',hair='none',top='singlet',bottom='resort_shorts',shoes='flipflops',garmentStyles={'singlet':S('jersey','#e9e6dc'),'resort_shorts':S('linen','#7a6a4f')},seed=13),
 P('cook_f','cook',.5,gender=0,ageYears=48,weight=.68,height=.4,skin='middleage_asian_female',hair='rehmanpolanski_hair_bun_brown',top='oversized_tee',bottom='trousers',shoes='flipflops',accessories=['apron'],garmentStyles={'oversized_tee':S('jersey','#b5423c'),'trousers':S('workwear','#2b2b33')},seed=14),
 P('cook_m','cook',.5,gender=1,ageYears=38,weight=.55,muscle=.55,height=.5,skin='middleage_asian_male',hair='short03',hat='baseball_cap',top='uniform_camp_shirt',bottom='baggy_jeans',shoes='flipflops',accessories=['apron'],garmentStyles={'uniform_camp_shirt':S('solid','#d9d6cc'),'baggy_jeans':S('denim','#2d3a50')},seed=15),
 P('diner1','sit_eat',.5,gender=1,ageYears=31,weight=.5,height=.5,skin='young_asian_male',hair='short04',outfit='male_casualsuit01',top='none',bottom='none',shoes='shoes02',seed=16),
 P('diner2','sit',.5,gender=0,ageYears=29,weight=.42,height=.5,skin='young_asian_female',hair='ponytail01',top='silk_blouse',bottom='trousers',shoes='flipflops',garmentStyles={'silk_blouse':S('solid','#d8c7b0'),'trousers':S('suiting','#3c3f4a')},seed=17,makeup=.3),
 P('diner3','sit',.5,gender=1,ageYears=55,weight=.7,height=.45,skin='middleage_asian_male',hair='short01',top='camp_shirt',bottom='trousers',shoes='loafers',garmentStyles={'camp_shirt':S('striped','#8fa3b5','#e6e6e6'),'trousers':S('suiting','#4a4438')},seed=18,hairTint='#777777'),
 P('diner4','sit_eat',.5,gender=0,ageYears=22,weight=.4,height=.55,skin='young_asian_female',hair='toigo_curled_under_bob',top='oversized_tee',bottom='baggy_jeans',shoes='sneakers',garmentStyles={'oversized_tee':S('jersey','#c9a13b'),'baggy_jeans':S('denim','#5a7391')},seed=19),
 P('clerk_f','clerk',.5,gender=0,ageYears=35,weight=.45,height=.5,skin='young_asian_female',hair='toigo_blunt_bob_with_bangs',top='uniform_shirt',bottom='pencil_skirt_midi',shoes='heels',garmentStyles={'uniform_shirt':S('solid','#b3161c'),'pencil_skirt_midi':S('suiting','#1b1b20')},accessories=['gold_necklace'],seed=20,makeup=.6),
 P('clerk_m','clerk',.5,gender=1,ageYears=44,weight=.6,height=.5,skin='middleage_asian_male',hair='short02',top='suit_shirt_tie',bottom='suit_trousers',shoes='oxfords',garmentStyles={'suit_trousers':S('suiting','#1c1e26')},seed=21),
 P('talk_f','talk_gestures',.3,gender=0,ageYears=41,weight=.55,height=.45,skin='middleage_asian_female',hair='toigo_inverted_bob',top='silk_blouse',bottom='pencil_skirt_midi',shoes='loafers',garmentStyles={'silk_blouse':S('solid','#7b2f5a'),'pencil_skirt_midi':S('suiting','#2a2a2f')},accessories=['pearl_necklace'],seed=22,makeup=.4),
 P('talk_m','talk',.6,gender=1,ageYears=49,weight=.62,height=.5,skin='middleage_asian_male',hair='short03',outfit='male_casualsuit04',top='none',bottom='none',shoes='shoes04',seed=23),
 P('phone_m','phone_call',.4,gender=1,ageYears=35,weight=.5,muscle=.55,height=.6,skin='young_asian_male',hair='short02',top='suit_shirt_tie',bottom='suit_trousers',shoes='oxfords',garmentStyles={'suit_trousers':S('suiting','#2c2f38')},seed=24),
 P('walk1','walk',0,gender=0,ageYears=25,weight=.42,height=.55,skin='young_asian_female',hair='long01',top='tank_top',bottom='baggy_jeans',shoes='sneakers',garmentStyles={'tank_top':S('jersey','#e6e1d6'),'baggy_jeans':S('denim','#42566e')},seed=25,makeup=.3),
 P('walk2','walk',0,gender=1,ageYears=30,weight=.5,muscle=.55,height=.62,skin='young_asian_male',hair='short04',top='racer_casual_shirt',bottom='cargo_shorts',shoes='sneakers',garmentStyles={'cargo_shorts':S('khaki','#8c7b5a')},seed=26),
 P('walk3','walk',0,gender=1,ageYears=60,weight=.6,height=.42,skin='old_asian_male',hair='short01',hairTint='#999999',top='uniform_camp_shirt',bottom='trousers',shoes='loafers',garmentStyles={'uniform_camp_shirt':S('solid','#9fb1a4'),'trousers':S('suiting','#3a352d')},seed=27),
 P('walk4','walk',0,gender=0,ageYears=52,weight=.62,height=.4,skin='middleage_asian_female',hair='rehmanpolanski_hair_bun_brown',top='camp_shirt',bottom='trousers',shoes='flipflops',garmentStyles={'camp_shirt':S('tropical','#b8574b','#f0d9b0'),'trousers':S('linen','#2e2b38')},seed=28),
 P('rider','ride_motorcycle',.5,gender=1,ageYears=36,weight=.5,height=.5,skin='young_asian_male',hair='none',top='uniform_shirt_long',bottom='baggy_jeans',shoes='sneakers',accessories=['open_face_helmet','biker'],garmentStyles={'uniform_shirt_long':S('solid','#d9601a'),'baggy_jeans':S('denim','#2f3d52')},seed=29),
]
PEOPLE[-1]['params']['accessories']=['open_face_helmet']

def fix(n,**k):
    q=[p for p in PEOPLE if p['name']==n][0]['params']
    if 'outfit' in k:
        for a in('top','bottom'): q[a]='none'
        q.pop('garmentStyles',None)
    q.update(k)
fix('texting_m',outfit='male_casualsuit02',shoes='shoes04')
fix('phone_m',outfit='male_casualsuit06',shoes='shoes02')
fix('walk2',outfit='male_casualsuit05',shoes='sneakers')
fix('walk1',outfit='female_casualsuit01',shoes='shoes04')
fix('diner4',outfit='female_casualsuit02',shoes='shoes04')
fix('clerk_m',outfit='male_casualsuit01',outfitTint='#e8e6e0',shoes='oxfords')
fix('walk3',outfit='male_casualsuit03',shoes='loafers')
fix('talk_f',hairTint='#2a1c14')
for p in PEOPLE: p['params'].setdefault('outfit','none')
fix('talk_f',hair='ponytail01',hairTint='#5a4238')
fix('talk_m',hair='short02',hairTint='#8a8078')
for p in PEOPLE: p['params'].setdefault('outfit','none')
