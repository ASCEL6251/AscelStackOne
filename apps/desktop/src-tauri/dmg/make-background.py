import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
icon_path, out_dir = sys.argv[1], sys.argv[2]
W, H = 660, 400
PAPER=(242,242,243); INK=(29,45,61); DEEP=(20,33,48); ACCENT=(89,128,166); TINT=(148,188,227)
def font(name, size, index=0):
    return ImageFont.truetype(f"/System/Library/Fonts/{name}", size, index=index)
def render(s):
    w,h=W*s,H*s
    img=Image.new('RGB',(w,h),PAPER)
    d=ImageDraw.Draw(img)
    # soft vertical gradient
    for y in range(h):
        t=y/h
        c=tuple(int(PAPER[i]*(1-t*0.06)+TINT[i]*t*0.06) for i in range(3))
        d.line([(0,y),(w,y)],fill=c)
    # faint grid
    for x in range(0,w,24*s): d.line([(x,0),(x,h)],fill=(232,234,238),width=1)
    for y in range(0,h,24*s): d.line([(0,y),(w,y)],fill=(232,234,238),width=1)
    # soft glow behind the two icon slots
    glow=Image.new('L',(w,h),0); g=ImageDraw.Draw(glow)
    for cx in (170,490):
        g.ellipse([(cx-90)*s,(200-90)*s,(cx+90)*s,(200+90)*s],fill=70)
    glow=glow.filter(ImageFilter.GaussianBlur(40*s))
    img.paste(Image.new('RGB',(w,h),(255,255,255)),(0,0),glow)
    d=ImageDraw.Draw(img)
    # top ink band
    d.rectangle([0,0,w,64*s],fill=DEEP)
    d.rectangle([0,64*s,w,66*s],fill=ACCENT)
    logo=Image.open(icon_path).convert('RGBA').resize((36*s,36*s),Image.LANCZOS)
    img.paste(logo,(24*s,14*s),logo)
    d.text((70*s,15*s),"AscelStack One",font=font("HelveticaNeue.ttc",20*s,index=1),fill=(255,255,255))
    d.text((70*s,40*s),"ERP · CRM · OPERATIONS",font=font("HelveticaNeue.ttc",9*s,index=0),fill=TINT,spacing=0)
    vf=font("Menlo.ttc",10*s)
    t="v0.3.0 · macOS"; tw=d.textlength(t,font=vf)
    d.text((w-24*s-tw,26*s),t,font=vf,fill=TINT)
    # heading
    hf=font("HelveticaNeue.ttc",15*s,index=0)
    t="Drag AscelStack One into Applications to install"; tw=d.textlength(t,font=hf)
    d.text(((w-tw)/2,92*s),t,font=hf,fill=INK)
    # arrow between icons (centres at x=170 and x=490, y=200)
    y=200*s; x1,x2=262*s,398*s
    for i,x in enumerate(range(x1,x2-14*s,10*s)):
        d.rounded_rectangle([x,y-2*s,x+6*s,y+2*s],radius=2*s,fill=ACCENT)
    d.polygon([(x2-16*s,y-10*s),(x2,y),(x2-16*s,y+10*s)],fill=ACCENT)
    # footer
    d.rectangle([0,(H-52)*s,w,h],fill=(234,236,240))
    d.line([(0,(H-52)*s),(w,(H-52)*s)],fill=(220,224,230),width=s)
    ff=font("HelveticaNeue.ttc",10*s)
    lines=["First launch: open Applications, right-click AscelStack One and choose Open.",
           "Only invited AscelStack members can sign in · ascelstack.com"]
    for i,t in enumerate(lines):
        tw=d.textlength(t,font=ff); d.text(((w-tw)/2,(H-42+i*16)*s),t,font=ff,fill=(90,104,120))
    return img
render(1).save(f"{out_dir}/bg.png"); render(2).save(f"{out_dir}/bg@2x.png")
