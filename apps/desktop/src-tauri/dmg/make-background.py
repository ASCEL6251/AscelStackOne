import sys, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
icon_path, out_dir = sys.argv[1], sys.argv[2]
W, H = 660, 400
def font(name, size, index=0): return ImageFont.truetype(f"/System/Library/Fonts/{name}", size, index=index)
def render(s):
    random.seed(7)
    w,h=W*s,H*s
    img=Image.new('RGB',(w,h),(6,10,22))
    d=ImageDraw.Draw(img)
    for y in range(h):  # deep-space vertical gradient
        t=y/h; d.line([(0,y),(w,y)],fill=(int(6+10*t),int(10+8*t),int(24+20*t)))
    # nebula clouds
    neb=Image.new('RGB',(w,h),(0,0,0)); nd=ImageDraw.Draw(neb)
    for cx,cy,r,c in [(330,215,190,(60,90,170)),(250,170,120,(110,70,170)),(430,250,130,(40,120,170)),(330,215,70,(150,190,240)),(560,90,110,(80,50,130)),(90,330,120,(30,70,130))]:
        nd.ellipse([(cx-r)*s,(cy-r*0.6)*s,(cx+r)*s,(cy+r*0.6)*s],fill=c)
    neb=neb.filter(ImageFilter.GaussianBlur(55*s))
    img=ImageChops.add(img,neb)
    # spiral arms of tiny stars around the centre (sense of rotation)
    arms=Image.new('RGB',(w,h),(0,0,0)); ad=ImageDraw.Draw(arms)
    cx,cy=330*s,215*s
    for arm in range(2):
        for i in range(900):
            t=i/900*3.4*math.pi; rr=(8+t*26)*s
            a=t+arm*math.pi+random.gauss(0,0.18)
            x=cx+rr*math.cos(a)*1.0+random.gauss(0,6*s); y=cy+rr*math.sin(a)*0.42+random.gauss(0,4*s)
            b=int(200*(1-t/(3.6*math.pi)))+30; r=random.choice([1,1,1,2])*s/2
            ad.ellipse([x-r,y-r,x+r,y+r],fill=(b,int(b*0.95),255))
    arms=arms.filter(ImageFilter.GaussianBlur(0.6*s))
    img=ImageChops.add(img,arms)
    core=Image.new('RGB',(w,h),(0,0,0)); ImageDraw.Draw(core).ellipse([cx-26*s,cy-12*s,cx+26*s,cy+12*s],fill=(255,240,220))
    img=ImageChops.add(img,core.filter(ImageFilter.GaussianBlur(14*s)))
    d=ImageDraw.Draw(img)
    # background stars + a few with diffraction glints
    for _ in range(420):
        x,y=random.uniform(0,w),random.uniform(0,h); r=random.choice([0.5,0.5,0.8,1.1])*s; b=random.randint(120,255)
        d.ellipse([x-r,y-r,x+r,y+r],fill=(b,b,min(255,b+20)))
    for x,y in [(60,90),(600,330),(520,60),(120,250),(610,190)]:
        x*=s;y*=s
        for L,a in ((9*s,170),(5*s,255)):
            d.line([(x-L,y),(x+L,y)],fill=(a,a,255),width=max(1,s//2)); d.line([(x,y-L),(x,y+L)],fill=(a,a,255),width=max(1,s//2))
    # shooting-star streaks
    for x0,y0,L in [(470,40,90),(150,60,60)]:
        for k in range(L*s):
            f=k/(L*s); v=int(255*f)
            d.point((x0*s+k, y0*s+k*0.35),fill=(v,v,255))
    # glass tiles behind the two icons so Finder's labels stay readable
    glass=Image.new('L',(w,h),0); gd=ImageDraw.Draw(glass)
    for c in (170,490): gd.rounded_rectangle([(c-82)*s,(200-82)*s,(c+82)*s,(200+96)*s],radius=22*s,fill=205)
    img.paste(Image.new('RGB',(w,h),(236,240,250)),(0,0),glass)
    d=ImageDraw.Draw(img)
    for c in (170,490): d.rounded_rectangle([(c-82)*s,(200-82)*s,(c+82)*s,(200+96)*s],radius=22*s,outline=(180,205,240),width=s)
    # glowing arrow
    glow=Image.new('RGB',(w,h),(0,0,0)); gl=ImageDraw.Draw(glow)
    y=200*s; x1,x2=262*s,400*s
    gl.line([(x1,y),(x2-14*s,y)],fill=(120,180,255),width=6*s); gl.polygon([(x2-18*s,y-12*s),(x2,y),(x2-18*s,y+12*s)],fill=(120,180,255))
    img=ImageChops.add(img,glow.filter(ImageFilter.GaussianBlur(7*s)))
    d=ImageDraw.Draw(img)
    for x in range(x1,x2-16*s,10*s): d.rounded_rectangle([x,y-2*s,x+6*s,y+2*s],radius=2*s,fill=(225,238,255))
    d.polygon([(x2-16*s,y-10*s),(x2,y),(x2-16*s,y+10*s)],fill=(225,238,255))
    # header text
    logo=Image.open(icon_path).convert('RGBA').resize((30*s,30*s),Image.LANCZOS)
    img.paste(logo,(24*s,20*s),logo)
    d.text((62*s,19*s),"AscelStack One",font=font("HelveticaNeue.ttc",19*s,index=1),fill=(255,255,255))
    d.text((62*s,42*s),"Drag the app into Applications to install",font=font("HelveticaNeue.ttc",11*s),fill=(170,195,230))
    vf=font("Menlo.ttc",10*s); t="v0.3.0 · macOS"; d.text((w-24*s-d.textlength(t,font=vf),28*s),t,font=vf,fill=(150,180,220))
    ff=font("HelveticaNeue.ttc",10*s)
    for i,t in enumerate(["First launch: right-click AscelStack One in Applications and choose Open.","Only invited AscelStack members can sign in · ascelstack.com"]):
        d.text(((w-d.textlength(t,font=ff))/2,(H-40+i*16)*s),t,font=ff,fill=(160,180,210))
    return img
render(1).save(f"{out_dir}/g.png"); render(2).save(f"{out_dir}/g@2x.png")
