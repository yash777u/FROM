# FROM — Interactive 3D Town

Playable 3D browser exploration of the *FROM* series town (Beaver Bank Valley, Nova Scotia), built with **Three.js** and **Vite** for both **Desktop** and **Mobile**.

## Features
- **Enterable Landmarks**: Mel's / Tian-Chen's Diner (with back storage), Colony House, Ancient Fieldstone Church (with Basement & Secret Bunker), Boyd's Post Office / Sheriff Station, 5 Town Houses, Randall's Coach Bus, and Motel Pool.
- **3rd-Person & 1st-Person Controls**: Articulated animated character (`WASD`, `Space` jump/mantle, `Shift` run, `V` 1st/3rd view, `E` interact, `F` flashlight, `M` map) plus full mobile touch HUD & fullscreen support.
- **Dynamic Atmosphere**: Mist Day, Dusk, and Night modes with pooled dynamic lighting and mobile optimization.

## Local Development
```bash
npm install
npm run dev
```

## Production Build / Vercel Deploy
```bash
npm run build
```
Import this repository in Vercel — `vercel.json` is preconfigured for Vite (`npm run build` → `dist`).
