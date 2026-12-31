export const COLLAPSED = 'bloodbridge.sidebar';
export const COMPACT = ['/map', '/chatbot'];
export const ROOMY = 1200;

export const FIRST = `try{var d=document.documentElement.dataset,s=localStorage;if(s.getItem('bloodbridge.token'))d.member='';d.rail=s.getItem('${COLLAPSED}')==='1'||innerWidth<${ROOMY}||/\\/(map|chatbot)\\/?$/.test(location.pathname)?'narrow':'wide'}catch(e){}`;
