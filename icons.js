'use strict';
(() => {
  const paths = {
    poll:'M3 5h1m4 0h9M3 12h1m4 0h13M3 19h1m4 0h6',
    flag:'M5 22V3m0 1q4-3 8-1t7 0v11q-3 2-7 0t-8 1',
    expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
    alerts:'M6 9a6 6 0 0 1 12 0c0 6 3 6 3 8H3c0-2 3-2 3-8Zm4 11a2.5 2.5 0 0 0 4 0',
    mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0m-7 7v4m-3 0h6',
    stop:'M6 6h12v12H6z',
    shield:'M12 2 3 6v5q1 7 9 11 8-4 9-11V6ZM8 12l3 3 5-6',
    mention:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm0-4v6q0 4 4 1a9 9 0 1 0-3 5',
    messages:'M5 4h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM3 6l8 6a1.8 1.8 0 0 0 2 0l8-6',
    settings:'M9.5 3l.7-1h3.6l.9 2.4 2 .9 2.4-.9 2.4 3.1-1 2.3.6 2 1.6 1.6-1.3 3.6-2.6.1-1.5 1.6-.4 2.4-3.5 1.1-1.8-1.7-2-.3-2.3 1-2.9-2.6.7-2.6-1.2-1.8-2.3-.9.2-3.7 2.4-.8 1.1-1.9-.5-2.4L8 3.3l1.5.8ZM15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0Z',
    send:'m3 3 18 9-18 9 2.5-9Zm3 9h15',
    camera:'M8 6l2-3h4l2 3h4q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2h4Zm8 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
    home:'M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z',
    media:'M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0ZM16 8l-2.6 5.4L8 16l2.6-5.4Z',
    bookmarks:'M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.5L5 21Z',
    profile:'M16.4 7.4a4.4 4.4 0 1 1-8.8 0 4.4 4.4 0 1 1 8.8 0ZM4 21c0-4.8 3.2-6.2 8-6.2s8 1.4 8 6.2Z',
    pen:'M13.5 5.5 18.5 10M4 20l5.4-1.1L21 7.3a2.1 2.1 0 0 0 0-3L19.7 3a2.1 2.1 0 0 0-3 0L5 14.6Z M3 6h6M6 3v6',
    exit:'M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5m6-14 5 5-5 5M21 12H9',
    search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
    trending:'m2 17 7-7 4 4 8-9m-6 0h6v6',
    users:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1M17 4.5a3.7 3.7 0 0 1 0 7m2 3a5 5 0 0 1 3 4.5v1',
    image:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3Zm-3 14 5-4 4 3 5-6 4 4M10 8.3a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 1 1 3.2 0Z',
    video:'M5 5h8q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3Zm11 5 6-4v12l-6-4',
    smile:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM8 14a4.6 4.6 0 0 0 8 0M9 9v.4M15 9v.4',
    chat:'M21 11.6a9 8.5 0 0 1-9 8.5 10.5 10.5 0 0 1-4-.8L3 21l1.5-4.8A8 8 0 0 1 3 11.6a9 8.5 0 0 1 18 0Z',
    repeat:'m6 2-4 4 4 4M2 6h14a4 4 0 0 1 4 4v2m-2 10 4-4-4-4m4 4H8a4 4 0 0 1-4-4v-2',
    heart:'M20.5 5.7a5.6 5.6 0 0 0-8.5.8 5.6 5.6 0 0 0-8.5-.8C-.7 10.4 4.6 16.3 12 21c7.4-4.7 12.7-10.6 8.5-15.3Z',
    chart:'M4 20v-7M9.3 20V4m5.4 16V9M20 20V6',
    share:'M12 15V3m-5 5 5-5 5 5M4 13v5q0 3 3 3h10q3 0 3-3v-5',
    close:'M6 6l12 12M6 18 18 6', plus:'M4 12h16M12 4v16', down:'m6 9 6 6 6-6',
    next:'m9 6 6 6-6 6', back:'M20 12H4m7-7-7 7 7 7',up:'M12 20V4m-7 7 7-7 7 7',
    copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5V4q0-1-2-1H5q-2 0-2 2v8q0 2 2 2h.2',
    trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
    pin:'M8 3h8m-7 0-1 8-3 3v1h14v-1l-3-3-1-8m-3 12v6',
    check:'m4 12 5 5L20 6', quote:'M10 6H3v7h4l-3 5h3l3-5Zm11 0h-7v7h4l-3 5h3l3-5Z',
    play:'M7 4v16l13-8Z', stack:'M3 4h7v7H3zm11 0h7v7h-7zM3 15h7v6H3zm11 0h7v6h-7z',
    feed:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM7 8h10M7 12h10M7 16h6',
    more:'M5 12h.1m6.9 0h.1m6.9 0h.1'
  }
  paths.review=paths.shield
  const badges = {
    google:'<path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.3h6a5.1 5.1 0 0 1-2.2 3.3v2.8h3.6c2.1-2 3.2-4.8 3.2-8.2Z"/><path fill="#34A853" d="M12 23c3 0 5.6-1 7.4-2.6l-3.6-2.8c-3.5 2.3-8.4.8-9.9-3.5H2.2V17A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.9 14.1a7 7 0 0 1 0-4.2V7H2.2a11 11 0 0 0 0 10Z"/><path fill="#EA4335" d="M12 5.4c1.7 0 3.2.6 4.4 1.7L19.6 4A11 11 0 0 0 2.2 7l3.7 2.9A6.5 6.5 0 0 1 12 5.4Z"/>',
    twitch:'<path fill="#a970ff" d="M5 1 1 5v15h5v4l4-4h4l8-8V1Z"/><path fill="#fff" d="M6 3h14v8l-4 4h-3l-3 3v-3H6Z"/><path stroke="#9146ff" stroke-width="2" d="M12 6v5m4-5v5"/>',
    verified:'<path fill="#ef4444" d="M12 0l3.1 2.2 3.8-.1 1.1 3.7 3.1 2.2-1.2 3.7 1.2 3.7-3.1 2.3-1.1 3.7-3.8-.1L12 24l-3.1-2.7-3.8.1L4 17.7.9 15.4l1.2-3.7L.9 8 4 5.8l1.1-3.7 3.8.1Z"/><path d="m7.4 12 3 3 6-6" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
  }
  badges.owner=badges.verified.replace('#ef4444','#ffcb50').replace('white','#362306')
  window.icon=(key,n=20)=>`<svg aria-hidden="true" class="ico ico-${key}" width="${n}" height="${n}" viewBox="0 0 24 24">${badges[key]||`<path d="${paths[key]}" stroke="currentColor" fill="none" stroke-width="${key==='more'?3.2:1.85}" stroke-linecap="round" stroke-linejoin="round"/>`}</svg>`
})();
