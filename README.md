# vscode-log-viewer README

Log file viewer.

## Features

* Monitor files based on glob pattern
    * Absolute or relative to workspace
    * Supports windows UNC paths
* Clear log view (without modifying the file)
* Automatically follow and unfollow tail based on scroll position
* Support for large log files (only loads last 64KB)
* Log highlighting (log4net)

## Example
```
"logViewer.watch": [
    {
        "title": "Demo App",
        "pattern": "/home/berni/Documentos/src/logger-sample/Logs/*.log"
    },
    {
        "title": "/var/logs",
        "pattern": "/var/log/**/*log"
    },
    {
        "title": "npm logs",
        "pattern": "/home/berni/.npm/_logs/*.log"
    }
]
```

![Screenshot](https://gitlab.com/berublan/vscode-log-viewer/raw/master/images/screenshot1.png)
