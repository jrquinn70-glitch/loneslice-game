const asset=name=>window.__LONESLICE_SHOP_ASSETS__?.[name]||'/assets/'+name;
export const STORE={
 url:'https://www.loneslice.com',
 medallion:asset('loneslice-medallion.jpeg'),
 products:[
  {id:'4Q2SSM4ZOEXYEZIXV23GTZQT',name:'LoneSlice Lame Knife',image:asset('lame-product.png'),url:'https://www.loneslice.com/product/loneslice-lame-knife/4Q2SSM4ZOEXYEZIXV23GTZQT',engravingZone:{x:.439,y:.432,width:.046,height:.027},previewZoom:3,videos:[]},
  {id:'XPJ5DJKLIKOGXQFSUFZ7I46A',name:'Lone Slice Mini Lame',image:asset('mini-lame.png'),url:'https://www.loneslice.com/product/lone-slice-mini-lame/XPJ5DJKLIKOGXQFSUFZ7I46A',engravingZone:{x:.611,y:.482,width:.022,height:.019},previewZoom:5,videos:[]}
 ],
 // Set the verified assistant URL to activate both header destinations.
 sammy:{image:asset('sourdough-sammy.jpeg'),url:null}
};
