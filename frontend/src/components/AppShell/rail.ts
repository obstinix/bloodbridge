export const COLLAPSED = 'bloodbridge.sidebar';
/** These have a panel of their own on the left, so the sidebar steps back beside it. */
export const COMPACT = ['/map', '/chatbot'];
/** Below this the page needs the room more than the sidebar's words do. */
export const ROOMY = 1200;

/**
 * Runs before the first paint. It marks a page opened by someone with a session, and the width of their sidebar,
 * so the room for it is there from the start and nothing meant for visitors is shown first.
 */
export const FIRST = `try{var d=document.documentElement.dataset,s=localStorage;if(s.getItem('bloodbridge.token'))d.member='';d.rail=s.getItem('${COLLAPSED}')==='1'||innerWidth<${ROOMY}||/\\/(map|chatbot)\\/?$/.test(location.pathname)?'narrow':'wide'}catch(e){}`;
