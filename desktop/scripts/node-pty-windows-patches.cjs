'use strict';
// Project Constellation lifecycle repairs for the exact MIT node-pty 1.1.0 JS sources.
// Keep upstream license headers; every input and output is verified by the shared patch applier.
const WINDOWS_PATCHES = [
  {
    file: 'lib/windowsPtyAgent.js',
    originalSha256: '8636d16b38266112204061a22b135734177c242837982fd3a4055be726efa64a',
    patchedSha256: 'f65c89b0105a72463320c404f5cc9e74ae99771786b98299279feb5a060205a4',
    replacements: [
      {before: String.raw`    WindowsPtyAgent.prototype._$onProcessExit = function (exitCode) {
        var _this = this;
        this._exitCode = exitCode;
        if (!this._useConptyDll) {
            this._flushDataAndCleanUp();
            this._outSocket.on('data', function () { return _this._flushDataAndCleanUp(); });
        }
    };
    WindowsPtyAgent.prototype._flushDataAndCleanUp = function () {
        var _this = this;
        if (this._useConptyDll) {
            return;
        }
        if (this._closeTimeout) {
            clearTimeout(this._closeTimeout);
        }
        this._closeTimeout = setTimeout(function () { return _this._cleanUpProcess(); }, FLUSH_DATA_INTERVAL);
    };
    WindowsPtyAgent.prototype._cleanUpProcess = function () {
        if (this._useConptyDll) {
            return;
        }
        this._inSocket.readable = false;
        this._outSocket.readable = false;
        this._outSocket.destroy();
    };
`, after: String.raw`    WindowsPtyAgent.prototype._$onProcessExit = function (exitCode) {
        this._exitCode = exitCode;
        if (!this._useConptyDll) {
            this._flushDataAndCleanUp();
        }
    };
    WindowsPtyAgent.prototype._flushDataAndCleanUp = function () {
        var _this = this;
        if (this._useConptyDll || this._constellationDispose || this._outSocket.destroyed) {
            return;
        }
        if (!this._constellationFlow) {
            var pause = function () {
                clearTimeout(_this._closeTimeout);
                _this._closeTimeout = undefined;
            };
            var schedule = function () { return _this._flushDataAndCleanUp(); };
            var close = function () { return _this._clearFlushDataListeners(); };
            this._constellationFlow = { pause: pause, schedule: schedule, close: close };
            this._outSocket.on('pause', pause);
            this._outSocket.on('resume', schedule);
            this._outSocket.on('data', schedule);
            this._outSocket.once('close', close);
        }
        clearTimeout(this._closeTimeout);
        this._closeTimeout = undefined;
        // A downstream pause is backpressure, not evidence that output ended.
        if (!this._outSocket.isPaused()) {
            this._closeTimeout = setTimeout(function () {
                _this._closeTimeout = undefined;
                if (!_this._outSocket.destroyed && !_this._outSocket.isPaused() && !_this._constellationDispose) {
                    _this._cleanUpProcess();
                }
            }, FLUSH_DATA_INTERVAL);
        }
    };
    WindowsPtyAgent.prototype._clearFlushDataListeners = function () {
        clearTimeout(this._closeTimeout);
        this._closeTimeout = undefined;
        var flow = this._constellationFlow;
        if (flow) {
            this._outSocket.removeListener('pause', flow.pause);
            this._outSocket.removeListener('resume', flow.schedule);
            this._outSocket.removeListener('data', flow.schedule);
            this._outSocket.removeListener('close', flow.close);
            this._constellationFlow = undefined;
        }
    };
    WindowsPtyAgent.prototype._cleanUpProcess = function () {
        if (this._useConptyDll) {
            return;
        }
        this._clearFlushDataListeners();
        this._outSocket.readable = false;
        this._outSocket.destroy();
    };
    WindowsPtyAgent.prototype.dispose = function () {
        var _this = this;
        if (this._constellationDispose) {
            return this._constellationDispose;
        }
        this._clearFlushDataListeners();
        // Natural output closure owns these exact handles. Do not rediscover or
        // kill processes using the exited shell PID.
        this._constellationDispose = Promise.resolve().then(function () {
            var input = _this._inSocket;
            var inputClosed = new Promise(function (resolve, reject) {
                if (input.closed) {
                    resolve();
                    return;
                }
                var onClose = function () { input.removeListener('error', onError); resolve(); };
                var onError = function (error) { input.removeListener('close', onClose); reject(error); };
                input.once('close', onClose);
                input.once('error', onError);
                input.destroy();
            });
            return Promise.all([inputClosed, _this._conoutSocketWorker.dispose()]).then(function () { });
        });
        return this._constellationDispose;
    };
`},
    ],
  },
  {
    file: 'lib/windowsConoutConnection.js',
    originalSha256: '1440f70908fb1f55911ac8e936a1230f68a9c00c03096fcef6788eac6aad9d62',
    patchedSha256: '54d15730595314e235ef1dc17bf0aa8de81c27786048da74d0b42c6d0d6b1a8b',
    replacements: [
      {before: String.raw`    ConoutConnection.prototype.connectSocket = function (socket) {
        socket.connect(conout_1.getWorkerPipeName(this._conoutPipeName));
    };
`, after: String.raw`    ConoutConnection.prototype.connectSocket = function (socket) {
        // READY can arrive after an early terminal close. Never resurrect its pipe.
        if (this._isDisposed || socket.destroyed) {
            return;
        }
        socket.connect(conout_1.getWorkerPipeName(this._conoutPipeName));
    };
`},
      {before: String.raw`    ConoutConnection.prototype.dispose = function () {
        if (!this._useConptyDll && this._isDisposed) {
            return;
        }
        this._isDisposed = true;
        // Drain all data from the socket before closing
        this._drainDataAndClose();
    };
`, after: String.raw`    ConoutConnection.prototype.dispose = function () {
        var _this = this;
        if (!this._disposePromise) {
            this._disposePromise = new Promise(function (resolve, reject) {
                _this._resolveDispose = resolve;
                _this._rejectDispose = reject;
            });
            // Legacy kill callers ignore the return. Observe rejection without
            // replacing the original promise or hiding it from later awaiters.
            this._disposePromise.catch(function () { });
        }
        if (!this._useConptyDll && this._isDisposed) {
            return this._disposePromise;
        }
        this._isDisposed = true;
        // Preserve DLL callers' repeated drain resets without replacing the
        // single completion promise or restarting a termination in progress.
        if (!this._constellationTerminating) {
            this._drainDataAndClose();
        }
        return this._disposePromise;
    };
`},
      {before: String.raw`    ConoutConnection.prototype._drainDataAndClose = function () {
        var _this = this;
        if (this._drainTimeout) {
            clearTimeout(this._drainTimeout);
        }
        this._drainTimeout = setTimeout(function () { return _this._destroySocket(); }, FLUSH_DATA_INTERVAL);
    };
`, after: String.raw`    ConoutConnection.prototype._drainDataAndClose = function () {
        var _this = this;
        if (this._constellationTerminating) {
            return;
        }
        if (this._drainTimeout) {
            clearTimeout(this._drainTimeout);
        }
        this._drainTimeout = setTimeout(function () {
            _this._drainTimeout = undefined;
            _this._constellationTerminating = true;
            Promise.resolve().then(function () { return _this._destroySocket(); }).then(_this._resolveDispose, _this._rejectDispose);
        }, FLUSH_DATA_INTERVAL);
    };
`},
    ],
  },
  {
    file: 'lib/windowsTerminal.js',
    originalSha256: 'c3a65716f53fed0135a8a633373d5f9c2ab092544d651f27ef0a67096dd3bcd9',
    patchedSha256: '82eb5c394a866b53d060aca439374c9c0fc2986c8f12399b3dee32aa08398ae7',
    replacements: [
      {before: String.raw`            // Cleanup after the socket is closed.
            _this._socket.on('close', function () {
                _this.emit('exit', _this._agent.exitCode);
                _this._close();
            });
`, after: String.raw`            // Natural close cleanup is registered outside ready_datapipe below.
`},
      {before: String.raw`        _this._file = file;
`, after: String.raw`        // Register before ready_datapipe too: an early closed pipe must still
        // release its exact worker and input socket before public exit.
        _this._socket.once('close', function () {
            _this._close();
            _this._constellationClose = Promise.resolve().then(function () {
                return _this._agent.dispose();
            }).then(function () {
                _this.emit('exit', _this._agent.exitCode);
            }, function (error) {
                var failure = new Error('Owned ConPTY cleanup is unconfirmed: ' + String(error && error.message || error));
                failure.code = 'ERR_PTY_CLEANUP_UNCONFIRMED';
                failure.cause = error;
                _this.emit('error', failure);
            });
        });
        _this._file = file;
`},
    ],
  },
];
module.exports = {WINDOWS_PATCHES};
