(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const coinsEl = document.getElementById("coins");
  const levelEl = document.getElementById("level");
  const housesEl = document.getElementById("houses");
  const buildHouseBtn = document.getElementById("buildHouse");
  const openLandBtn = document.getElementById("openLand");
  const messageEl = document.getElementById("message");

  const WORLD = { w: 1600, h: 1000 };
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let view = { w: 800, h: 500 };
  let last = performance.now();
  let coinTimer = 0;
  let incomeTimer = 0;
  let saveTimer = 0;
  let messageTimer = 0;

  const keys = {};
  const state = {
    coins: 250,
    xp: 0,
    level: 1,
    houses: [],
    unlockedLand: false,
    collected: 0
  };

  const player = {
    x: 410, y: 510, r: 18,
    speed: 245,
    dir: 1,
    bob: 0
  };

  const coinSpots = [
    {x: 280,y:350},{x:360,y:650},{x:520,y:370},{x:620,y:560},
    {x:740,y:350},{x:820,y:600},{x:930,y:440},{x:1060,y:650},
    {x:1180,y:380},{x:1320,y:580},{x:1450,y:430}
  ];

  const coins = coinSpots.map((p,i)=>({id:i,x:p.x,y:p.y,r:12,active:true,spin:i}));

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem("desaCoinV1") || "null");
      if (!saved) return;
      state.coins = saved.coins ?? 250;
      state.xp = saved.xp ?? 0;
      state.level = saved.level ?? 1;
      state.houses = Array.isArray(saved.houses) ? saved.houses : [];
      state.unlockedLand = !!saved.unlockedLand;
      state.collected = saved.collected ?? 0;
      player.x = saved.player?.x ?? 410;
      player.y = saved.player?.y ?? 510;
      coins.forEach((c,i)=>c.active = saved.coinsActive?.[i] ?? true);
    } catch(e) {}
  }

  function save() {
    localStorage.setItem("desaCoinV1", JSON.stringify({
      coins: state.coins, xp: state.xp, level: state.level,
      houses: state.houses, unlockedLand: state.unlockedLand,
      collected: state.collected,
      player: {x: player.x, y: player.y},
      coinsActive: coins.map(c=>c.active)
    }));
  }

  function showMessage(text) {
    messageEl.textContent = text;
    messageEl.classList.add("show");
    clearTimeout(messageTimer);
    messageTimer = setTimeout(()=>messageEl.classList.remove("show"), 1600);
  }

  function updateUI() {
    coinsEl.textContent = Math.floor(state.coins).toLocaleString("id-ID");
    levelEl.textContent = state.level;
    housesEl.textContent = state.houses.length;
    buildHouseBtn.disabled = state.coins < 100;
    openLandBtn.disabled = state.unlockedLand || state.coins < 300;
  }

  function gainXP(n) {
    state.xp += n;
    const need = state.level * 10;
    if (state.xp >= need) {
      state.xp -= need;
      state.level++;
      showMessage(`🎉 Level ${state.level}! Desa semakin maju.`);
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = rect.width;
    view.h = rect.height;
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }

  function camera() {
    const maxX = Math.max(0, WORLD.w - view.w);
    const maxY = Math.max(0, WORLD.h - view.h);
    return {
      x: Math.max(0, Math.min(maxX, player.x - view.w/2)),
      y: Math.max(0, Math.min(maxY, player.y - view.h/2))
    };
  }

  function dist(a,b) {
    return Math.hypot(a.x-b.x, a.y-b.y);
  }

  function move(dt) {
    let dx=0, dy=0;
    if (keys.ArrowLeft || keys.a || keys.left) dx--;
    if (keys.ArrowRight || keys.d || keys.right) dx++;
    if (keys.ArrowUp || keys.w || keys.up) dy--;
    if (keys.ArrowDown || keys.s || keys.down) dy++;
    if (dx || dy) {
      const len = Math.hypot(dx,dy);
      dx/=len; dy/=len;
      player.x += dx*player.speed*dt;
      player.y += dy*player.speed*dt;
      if (dx) player.dir = Math.sign(dx);
      player.bob += dt*10;
    }
    const margin = 35;
    const landMaxX = state.unlockedLand ? WORLD.w-margin : 1030;
    player.x = Math.max(margin, Math.min(landMaxX, player.x));
    player.y = Math.max(margin, Math.min(WORLD.h-margin, player.y));
  }

  function collectCoins() {
    for (const c of coins) {
      if (c.active && dist(player,c) < player.r + c.r + 5) {
        c.active = false;
        state.coins += 10;
        state.collected++;
        gainXP(1);
        showMessage("🪙 +10 koin");
      }
    }
  }

  function spawnCoin() {
    if (coins.filter(c=>c.active).length >= 13) return;
    const minX = state.unlockedLand ? 120 : 120;
    const maxX = state.unlockedLand ? 1500 : 980;
    const x = minX + Math.random()*(maxX-minX);
    const y = 150 + Math.random()*700;
    coins.push({id:Date.now()+Math.random(),x,y,r:12,active:true,spin:Math.random()*6});
  }

  function update(dt) {
    move(dt);
    collectCoins();

    coinTimer += dt;
    if (coinTimer > 2.5) {
      coinTimer = 0;
      spawnCoin();
    }

    incomeTimer += dt;
    if (incomeTimer >= 1) {
      const income = state.houses.length;
      if (income) state.coins += income;
      incomeTimer = 0;
    }

    saveTimer += dt;
    if (saveTimer >= 5) {
      saveTimer = 0;
      save();
    }
    updateUI();
  }

  function roundedRect(x,y,w,h,r) {
    const rr=Math.min(r,w/2,h/2);
    ctx.beginPath();
    ctx.moveTo(x+rr,y);
    ctx.arcTo(x+w,y,x+w,y+h,rr);
    ctx.arcTo(x+w,y+h,x,y+h,rr);
    ctx.arcTo(x,y+h,x,y,rr);
    ctx.arcTo(x,y,x+w,y,rr);
    ctx.closePath();
  }

  function drawBackground(cam) {
    ctx.fillStyle="#79ae55";
    ctx.fillRect(0,0,view.w,view.h);

    // grid
    ctx.save();
    ctx.translate(-cam.x,-cam.y);
    for(let x=0;x<WORLD.w;x+=50){
      for(let y=0;y<WORLD.h;y+=50){
        if(((x/50+y/50)%2)===0) {
          ctx.fillStyle="rgba(255,255,255,.025)";
          ctx.fillRect(x,y,50,50);
        }
      }
    }

    // water / river
    ctx.fillStyle="#4f9bb0";
    ctx.beginPath();
    ctx.moveTo(0,80);
    ctx.bezierCurveTo(260,150,340,20,600,100);
    ctx.bezierCurveTo(850,190,1000,20,1250,105);
    ctx.bezierCurveTo(1400,150,1510,100,1600,120);
    ctx.lineTo(1600,0); ctx.lineTo(0,0); ctx.closePath();
    ctx.fill();

    // roads
    ctx.fillStyle="#d8bd78";
    ctx.fillRect(0,475,WORLD.w,58);
    ctx.fillRect(370,0,62,WORLD.h);

    // locked land
    if(!state.unlockedLand){
      ctx.fillStyle="rgba(45,55,35,.38)";
      ctx.fillRect(1040,100,560,800);
      ctx.fillStyle="#fff";
      ctx.font="900 22px Arial";
      ctx.textAlign="center";
      ctx.fillText("🔒 AREA TERKUNCI",1320,455);
      ctx.font="13px Arial";
      ctx.fillText("Buka dengan 300 🪙",1320,480);
    }

    // trees
    const trees = [
      [120,220],[190,760],[260,180],[720,180],[850,780],[960,220],
      [1150,240],[1400,250],[1480,760],[1320,820],[720,850],[90,470]
    ];
    for(const [x,y] of trees) drawTree(x,y);

    ctx.restore();
  }

  function drawTree(x,y){
    ctx.fillStyle="#67462e";
    ctx.fillRect(x-4,y+12,8,25);
    ctx.fillStyle="#2f693c";
    ctx.beginPath(); ctx.arc(x,y,23,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#3f8148";
    ctx.beginPath(); ctx.arc(x-10,y-8,16,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(x+12,y-6,15,0,Math.PI*2); ctx.fill();
  }

  function drawHouse(h,cam) {
    const x=h.x-cam.x, y=h.y-cam.y;
    ctx.save();
    ctx.translate(x,y);
    ctx.fillStyle="#8d623d";
    ctx.fillRect(-25,-5,50,35);
    ctx.fillStyle="#7b3f2e";
    ctx.beginPath();
    ctx.moveTo(-32,-5); ctx.lineTo(0,-32); ctx.lineTo(32,-5); ctx.closePath(); ctx.fill();
    ctx.fillStyle="#d8a94e";
    ctx.fillRect(-8,9,16,21);
    ctx.fillStyle="#91c8d6";
    ctx.fillRect(-20,4,10,9);
    ctx.fillRect(10,4,10,9);
    ctx.restore();
  }

  function drawCoin(c,cam,t) {
    if(!c.active) return;
    const x=c.x-cam.x, y=c.y-cam.y;
    const squish=0.72+Math.abs(Math.sin(t*4+c.spin))*0.28;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(squish,1);
    ctx.fillStyle="#f4c542";
    ctx.beginPath(); ctx.arc(0,0,c.r,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle="#9c6e1f"; ctx.lineWidth=2; ctx.stroke();
    ctx.fillStyle="#fff0a6";
    ctx.font="bold 11px Arial";
    ctx.textAlign="center"; ctx.textBaseline="middle";
    ctx.fillText("$",0,1);
    ctx.restore();
  }

  function drawPlayer(cam) {
    const x=player.x-cam.x, y=player.y-cam.y;
    const bob=Math.sin(player.bob)*2;
    ctx.save();
    ctx.translate(x,y+bob);
    ctx.scale(player.dir,1);
    // shadow
    ctx.fillStyle="rgba(0,0,0,.2)";
    ctx.beginPath(); ctx.ellipse(0,22,17,6,0,0,Math.PI*2); ctx.fill();
    // body
    ctx.fillStyle="#3c67b1";
    ctx.fillRect(-13,-3,26,27);
    // head
    ctx.fillStyle="#f1c28e";
    ctx.beginPath(); ctx.arc(0,-18,14,0,Math.PI*2); ctx.fill();
    // hair
    ctx.fillStyle="#4a2d1f";
    ctx.beginPath(); ctx.arc(0,-23,14,Math.PI,Math.PI*2); ctx.fill();
    // face
    ctx.fillStyle="#222";
    ctx.beginPath(); ctx.arc(5,-18,2,0,Math.PI*2); ctx.fill();
    // legs
    ctx.fillStyle="#253e71";
    ctx.fillRect(-11,23,8,12); ctx.fillRect(3,23,8,12);
    // tool
    ctx.strokeStyle="#6b4728"; ctx.lineWidth=4;
    ctx.beginPath(); ctx.moveTo(14,2); ctx.lineTo(22,-17); ctx.stroke();
    ctx.restore();
  }

  function draw(t) {
    const cam=camera();
    ctx.clearRect(0,0,view.w,view.h);
    drawBackground(cam);

    // world objects
    for(const h of state.houses) drawHouse(h,cam);
    for(const c of coins) drawCoin(c,cam,t);

    drawPlayer(cam);

    // progress indicator
    ctx.fillStyle="rgba(0,0,0,.35)";
    ctx.fillRect(12,view.h-62,230,43);
    ctx.fillStyle="#fff";
    ctx.font="bold 11px Arial";
    ctx.fillText(`XP ${state.xp}/${state.level*10}`,22,view.h-45);
    ctx.fillStyle="#7ecb66";
    const p=Math.min(1,state.xp/(state.level*10));
    ctx.fillRect(22,view.h-37,190*p,8);
  }

  function buildHouse() {
    if(state.coins < 100) {
      showMessage("Koin belum cukup. Butuh 100 🪙");
      return;
    }
    const spots = [
      {x:500,y:500},{x:575,y:500},{x:500,y:590},{x:575,y:590},
      {x:650,y:500},{x:650,y:590},{x:730,y:500},{x:730,y:590}
    ];
    const pos = spots[state.houses.length % spots.length];
    state.coins -= 100;
    state.houses.push({x:pos.x,y:pos.y});
    gainXP(3);
    showMessage("🏠 Rumah dibangun! +1 🪙/detik");
    save();
  }

  function openLand() {
    if(state.unlockedLand) return;
    if(state.coins < 300) {
      showMessage("Butuh 300 🪙 untuk membuka area.");
      return;
    }
    state.coins -= 300;
    state.unlockedLand = true;
    gainXP(10);
    showMessage("🌳 Area baru terbuka!");
    save();
  }

  function keyDown(e) {
    keys[e.key] = true;
    if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key)) e.preventDefault();
  }
  function keyUp(e) { keys[e.key] = false; }

  window.addEventListener("keydown",keyDown);
  window.addEventListener("keyup",keyUp);
  window.addEventListener("resize",resize);

  document.querySelectorAll("#touch-controls button").forEach(btn=>{
    const key=btn.dataset.key;
    const on=()=>keys[key]=true;
    const off=()=>keys[key]=false;
    btn.addEventListener("pointerdown",e=>{e.preventDefault();on();});
    ["pointerup","pointercancel","pointerleave"].forEach(ev=>btn.addEventListener(ev,off));
  });

  buildHouseBtn.addEventListener("click",buildHouse);
  openLandBtn.addEventListener("click",openLand);

  document.getElementById("reset").addEventListener("click",()=>{
    if(confirm("Reset semua progres game?")) {
      localStorage.removeItem("desaCoinV1");
      location.reload();
    }
  });

  load();
  resize();
  updateUI();

  function loop(now) {
    const dt=Math.min((now-last)/1000,0.05);
    last=now;
    update(dt);
    draw(now/1000);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
