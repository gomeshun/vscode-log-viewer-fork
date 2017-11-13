import * as vscode from "vscode";
import * as path from "path";

interface Watch {
    pattern: string;
    title?: string;
}



export function toLogUri(w: Watch): vscode.Uri {
    let uriStr;
    if (w.title) {
        //the only way I found to control the title of the tab is with the path of the uri
        //so if we have a title use it as the path of the uri

        let tabTitle = w.title;

        //add extension so that is asociated with appropiate syntax highlighting
        const ext = path.extname(w.pattern);
        if (ext) {
            const idx = w.title.indexOf(ext);
            if (idx > -1 && idx === (w.title.length - ext.length)) {
                //already has extension
            } else {
                tabTitle = w.title + ext;
            }
        } else {
            tabTitle = w.title + ".log";
        }

        //"_" will become the authority
        uriStr = "log://_/" + encodeURIComponent(tabTitle)
            + "?" + encodeURIComponent(w.pattern)
            //also add title as fragment to be able to retrive original title
            + "#" + encodeURIComponent(w.title);
    } else {
        const fileUri = vscode.Uri.file(w.pattern).toString();
        uriStr = fileUri.replace(/^file:/, "log:");
    }
    return vscode.Uri.parse(uriStr);
}

export function fromLogUri(logUri: vscode.Uri): Watch {
    let pattern;
    let title;
    if (logUri.query) {
        pattern = logUri.query;
        title = logUri.fragment;
    } else {
        pattern = logUri.fsPath;
    }
    return {
        pattern: pattern,
        title: title,
    };
}