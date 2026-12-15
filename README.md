# 寶島風情畫 3D

七關橫向捲動射擊遊戲。主角、敵機、砲塔、地形和魔王使用低多邊形網格，搭配臺灣各地影像。正交鏡頭下的移動、命中與地形碰撞都在 2D 平面上。

## 啟動

在專案根目錄執行以下指令，再開啟 [http://localhost:8000](http://localhost:8000)。遊戲可以部署到任何支援 ES modules 的靜態網站，執行時沒有第三方套件依賴。

```sh
python3 -m http.server 8000
```

方向鍵或 WASD 移動，Space、J 或 Z 射擊，K、X 或 B 放炸彈。P 暫停，M 靜音。手機橫向遊玩時，在左側「滑動移動」區按住並輕推即可移動戰機。推得越遠速度越快，放手即停止移動。右側可同時操作射擊與炸彈。上方關卡按鈕可選擇起始關卡。

## 更新關卡和配樂

編輯 `docs/level*.md` 或 `docs/level*.tmd` 後，執行對應的編譯命令。音樂編譯需要 `tmd` CLI。瀏覽器透過 Web Audio 即時合成音樂與音效。

```sh
python3 scripts/parse_levels.py
python3 scripts/compile_tmd.py
node --test
```

- `js/game.js` 與 `js/entities.js` 處理捲軸、關卡流程、碰撞及敵我行為。
- `js/mesh.js`、`js/models.js` 與 `js/scene.js` 處理 3D 投影、模型與場景。
- `js/audio.js` 處理配樂排程及合成音效。
