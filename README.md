# vscode-log-viewer README

Log file viewer.

## Features

* Monitor files based on glob pattern
* Clear log view (without modifying the file)
* Follow log tail
* Support for large log files (only loads last 64KB)
* Log highlighting (log4net)

Provides a view for watches you define.

When you open a log watch some options appear on the left in the status bar

## Extension Settings

* `logViewer.watch`: array of watches, any of
    * glob pattern `string`
    * object `{ "title": string, "pattern": string }`
* `logViewer.chokidarWatchOptions`: options to pass to chokidar

Suggestion: save the settings as workspace settings in an empty folder