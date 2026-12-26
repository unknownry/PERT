import { app, BrowserWindow, Menu } from "electron";
import { fileURLToPath } from "node:url";

Menu.setApplicationMenu(null);

function createWindow() {
	    const win = new BrowserWindow({ width: 1280, height: 900 });
	    win.loadFile(fileURLToPath(new URL("./index.html", import.meta.url)));
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
