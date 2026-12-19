from PIL import Image
S='shots/'
specs={
 # name: (src, box) box in 2880x1800 px
 'shop-home':('shop-home',(0,0,2880,1800)),
 'ecom-home':('ecom-home',(0,0,2880,1800)),
 'sme-home':('sme-home',(0,0,2880,1800)),
 'shop-data':('shop-data',(0,0,2880,1800)),
 'shop-opps':('shop-opps',(0,0,2880,1800)),
 'ecom-marketing':('ecom-marketing',(0,0,2880,1800)),
 'ecom-integrations':('ecom-integrations',(0,0,2880,1800)),
 'ecom-risks':('ecom-risks',(0,0,2880,1800)),
 'shop-assistant':('shop-assistant',(0,0,2880,1800)),
 'ecom-delivery':('ecom-delivery',(0,0,2880,1800)),
 'ecom-profit':('ecom-profit',(0,0,2880,1800)),
 'campaign-kpi':('ecom-campaign',(560,180,2880,790)),
 'risk-detail':('ecom-risk-detail',(560,180,2880,1600)),
}
for n,(src,box) in specs.items():
    im=Image.open(S+src+'.png').convert('RGB').crop(box)
    if im.width>2200: im=im.resize((2200,round(im.height*2200/im.width)),Image.LANCZOS)
    im.save('img/'+n+'.jpg',quality=88); print(n,im.size)
im=Image.open(S+'sme-performance.png').convert('RGB').crop((560,180,2880,1100)); im.save('img/sme-perf.jpg',quality=88); print(im.size)
im=Image.open(S+'sme-performance.png').convert('RGB').crop((596,606,1702,1018)); im.save('img/sme-result.jpg',quality=90); print(im.size)
