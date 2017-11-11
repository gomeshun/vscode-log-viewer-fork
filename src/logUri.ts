import * as vscode from "vscode";

interface Watch {
    pattern: string;
    title?: string;
}

export function toLogUri(w: Watch): vscode.Uri {
    let uriStr;
    if (w.title) {
        //the only way I found to control the title of the tab is with the path of the uri
        //so if we have a title use it as the path

        //add ".log" so that it's associated with our syntax hightlighting
        //remove "/" because at the begining will make the vscode.Uri.parse,
        //and if somewhere else only the part after the last "/" will be show as title
        const title = w.title
            .replace(/(\.log)?$/, ".log")
            .replace(/\//g, "_");
        uriStr = "log:///" + encodeURIComponent(title) +
            "#" + encodeURIComponent(w.pattern);
    } else {
        const fileUri = vscode.Uri.file(w.pattern).toString();
        uriStr = fileUri.replace(/^file:/, "log:");
    }
    return vscode.Uri.parse(uriStr);
}

export function fromLogUri(logUri: vscode.Uri): Watch {
    let pattern;
    let title;
    if (logUri.fragment) {
        pattern = logUri.fragment;
        title = logUri.fsPath;
    } else {
        pattern = logUri.fsPath;
    }
    return {
        pattern: pattern,
        title: title,
    };
}