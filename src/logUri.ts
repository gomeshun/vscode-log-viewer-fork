import * as vscode from "vscode";
import * as path from "path";

interface Watch {
    readonly pattern: string;
    readonly title?: string;
}

export function toLogUri(w: Watch): vscode.Uri {
    //the only way I found to control the title of the tab is with the path of the uri
    //so if we have a title use it as the path of the uri
    let tabTitle = w.title || w.pattern;

    //add extension so that is asociated with appropiate syntax highlighting
    const ext = path.extname(w.pattern);
    if (ext && ext !== "." && ext.indexOf("*") === -1) {
        if (!tabTitle.endsWith(ext)) {
            tabTitle = tabTitle + ext;
        }
    } else {
        tabTitle = tabTitle + ".log";
    }

    //"logviewer" will become the authority part
    let uriStr = "log://logviewer/" + encodeURIComponent(tabTitle) + "?" + encodeURIComponent(w.pattern);
    if (w.title) {
        //also add original title as fragment
        uriStr = uriStr + "#" + encodeURIComponent(w.title);
    }
    return vscode.Uri.parse(uriStr);
}

export function fromLogUri(logUri: vscode.Uri): Watch {
    const pattern = logUri.query;
    let title;
    if (logUri.fragment) {
        title = logUri.fragment;
    }
    return {
        pattern: pattern,
        title: title,
    };
}