//! Licensed to the .NET Foundation under one or more agreements.
//! The .NET Foundation licenses this file to you under the MIT license.
//! This is generated file, see src/native/rollup.config.js

let e,t,o;const n={},r={},s={},i={},a={},l={},c={},u={},d={};function m(n,r){if(!Array.isArray(n))throw new Error("Expected internals to be an array");if(!Array.isArray(n[1]))throw new Error("Expected internal updates to be an array");if(void 0===e)e=n;else if(e!==n)throw new Error("Cannot replace internals");if(void 0===o&&(o=e[0]),"object"!=typeof o)throw new Error("Expected internals to have RuntimeAPI");void 0===t&&(t=o.Module);const s=e[1];r&&!s.includes(r)&&s.push(r);for(const t of e[1])t(e)}function f(){0===Object.keys(s).length&&e[3]&&function(e,t,o,n){const r={debug:e[0],info:e[1],warn:e[2],error:e[3]},s={check:e[4],fastCheck:e[5]},i={resolveRunMainPromise:e[6],rejectRunMainPromise:e[7],getRunMainPromise:e[8],createPromiseCompletionSource:e[9],isControllablePromise:e[10],getPromiseCompletionSource:e[11],isExited:e[12],isRuntimeRunning:e[13],addOnExitListener:e[14],abortStartup:e[15],quitNow:e[16],exit:e[17],normalizeException:e[18],fetchSatelliteAssemblies:e[19],fetchLazyAssembly:e[20]};Object.assign(n,i),Object.assign(t,r),Object.assign(o,s)}(e[3],n,r,s),0===Object.keys(i).length&&e[4]&&function(e,t){const o={bindJSImportST:e[0],invokeJSImportST:e[1],releaseCSOwnedObject:e[2],resolveOrRejectPromise:e[3],cancelPromise:e[4],invokeJSFunction:e[5],forceDisposeProxies:e[6],abortInteropTimers:e[7]};Object.assign(t,o)}(e[4],i),0===Object.keys(a).length&&e[5]&&function(e,t){const o={registerDllBytes:e[0],installVfsFile:e[1],loadIcuData:e[2],initializeCoreCLR:e[3],registerPdbBytes:e[4],instantiateWebcilModule:e[5]};Object.assign(t,o)}(e[5],a),0===Object.keys(u).length&&e[8]&&function(e,t){const o={utf16ToString:e[0],stringToUTF16:e[1],stringToUTF16Ptr:e[2],stringToUTF8Ptr:e[3],stringToUTF8:e[4],utf8ToStringRelaxed:e[5],zeroRegion:e[6],arrayBufferNeedsCopy:e[7],viewOrCopy:e[8],abortBackgroundTimers:e[9],abortPosix:e[10],getExitStatus:e[11],runBackgroundTimers:e[12]};Object.assign(t,o)}(e[8],u),0===Object.keys(l).length&&e[6]&&function(e,t){const o={SystemInteropJS_GetManagedStackTrace:e[0],SystemInteropJS_CallDelegate:e[1],SystemInteropJS_CompleteTask:e[2],SystemInteropJS_ReleaseJSOwnedObjectByGCHandle:e[3],SystemInteropJS_BindAssemblyExports:e[4],SystemInteropJS_CallJSExport:e[5]};Object.assign(t,o)}(e[6],l),0===Object.keys(c).length&&e[7]&&function(e,t){const o={getWasmMemory:e[0],getWasmTable:e[1],SystemJS_ScheduleDiagnosticServer:e[2],SystemJS_GetMethodName:e[3]};Object.assign(t,o)}(e[7],c),0===Object.keys(d).length&&e[9]&&function(e,t){const o={symbolicateStackTrace:e[0],installNativeSymbols:e[1],ds_rt_websocket_create:e[2],ds_rt_websocket_send:e[3],ds_rt_websocket_poll:e[4],ds_rt_websocket_recv:e[5],ds_rt_websocket_close:e[6],ds_rt_browser_performance_measure:e[7]};Object.assign(t,o)}(e[9],d)}const p={configLoaded:[]},h=globalThis,g="object"==typeof process&&"object"==typeof process.versions&&"string"==typeof process.versions.node,b="function"==typeof importScripts,y="object"==typeof window||b&&!g,v=!y&&!g,w="/",R={};function A(){return R}function E(){if(!R.mainAssemblyName)throw new Error("Loader configuration error: 'mainAssemblyName' is required.");if(!R.resources||!R.resources.coreAssembly||0===R.resources.coreAssembly.length)throw new Error("Loader configuration error: 'resources.coreAssembly' is required and must contain at least one assembly.")}function x(e){var t;void 0===(t=R).appendElementOnExit&&(t.appendElementOnExit=!1),void 0===t.logExitCode&&(t.logExitCode=!1),void 0===t.exitOnUnhandledError&&(t.exitOnUnhandledError=!1),void 0===t.loadAllSatelliteResources&&(t.loadAllSatelliteResources=!1),void 0===t.debugLevel&&(t.debugLevel=0),void 0===t.diagnosticTracing&&(t.diagnosticTracing=!1),void 0===t.virtualWorkingDirectory&&(t.virtualWorkingDirectory=w),void 0===t.maxParallelDownloads&&(t.maxParallelDownloads=16),void 0===t.enableDownloadRetry&&(t.enableDownloadRetry=!0),void 0===t.applicationEnvironment&&(t.applicationEnvironment="Production"),P(t),P(e),function(e,t){if(e===t||null==t)return e;(function(e,t){if(e===t||null==t)return e;t.hash=t.hash??e.hash,t.coreAssembly=[...e.coreAssembly,...t.coreAssembly||[]],t.assembly=[...e.assembly,...t.assembly||[]],t.lazyAssembly=[...e.lazyAssembly,...t.lazyAssembly||[]],t.corePdb=[...e.corePdb,...t.corePdb||[]],t.pdb=[...e.pdb,...t.pdb||[]],t.jsModuleNative=[...e.jsModuleNative,...t.jsModuleNative||[]],t.jsModuleDiagnostics=[...e.jsModuleDiagnostics,...t.jsModuleDiagnostics||[]],t.jsModuleRuntime=[...e.jsModuleRuntime,...t.jsModuleRuntime||[]],t.wasmSymbols=[...e.wasmSymbols,...t.wasmSymbols||[]],t.wasmNative=[...e.wasmNative,...t.wasmNative||[]],t.icu=[...e.icu,...t.icu||[]],t.vfs=[...e.vfs,...t.vfs||[]],t.appsettings=[...e.appsettings,...t.appsettings||[]],t.modulesAfterConfigLoaded=[...e.modulesAfterConfigLoaded,...t.modulesAfterConfigLoaded||[]],t.modulesAfterRuntimeReady=[...e.modulesAfterRuntimeReady,...t.modulesAfterRuntimeReady||[]],t.extensions={...e.extensions,...t.extensions||{}};for(const o in{...e.satelliteResources,...t.satelliteResources||{}})t.satelliteResources[o]=[...e.satelliteResources[o]||[],...t.satelliteResources[o]||[]];Object.assign(e,t)})(e.resources,t.resources),t.appendElementOnExit=void 0!==t.appendElementOnExit?t.appendElementOnExit:e.appendElementOnExit,t.logExitCode=void 0!==t.logExitCode?t.logExitCode:e.logExitCode,t.exitOnUnhandledError=void 0!==t.exitOnUnhandledError?t.exitOnUnhandledError:e.exitOnUnhandledError,t.loadAllSatelliteResources=void 0!==t.loadAllSatelliteResources?t.loadAllSatelliteResources:e.loadAllSatelliteResources,t.mainAssemblyName=void 0!==t.mainAssemblyName?t.mainAssemblyName:e.mainAssemblyName,t.virtualWorkingDirectory=void 0!==t.virtualWorkingDirectory?t.virtualWorkingDirectory:e.virtualWorkingDirectory,t.debugLevel=void 0!==t.debugLevel?t.debugLevel:e.debugLevel,t.diagnosticTracing=void 0!==t.diagnosticTracing?t.diagnosticTracing:e.diagnosticTracing,t.applicationEnvironment=void 0!==t.applicationEnvironment?t.applicationEnvironment:e.applicationEnvironment,t.environmentVariables={...e.environmentVariables,...t.environmentVariables},t.runtimeOptions=[...e.runtimeOptions,...t.runtimeOptions],t.runtimeConfig.runtimeOptions.configProperties={...e.runtimeConfig.runtimeOptions.configProperties,...t.runtimeConfig.runtimeOptions.configProperties};const o=e.resources;Object.assign(e,t),e.resources=o}(R,e)}function P(e){e.resources||(e.resources={}),function(e){e.coreAssembly||(e.coreAssembly=[]),e.assembly||(e.assembly=[]),e.lazyAssembly||(e.lazyAssembly=[]),e.corePdb||(e.corePdb=[]),e.pdb||(e.pdb=[]),e.jsModuleNative||(e.jsModuleNative=[]),e.jsModuleDiagnostics||(e.jsModuleDiagnostics=[]),e.jsModuleRuntime||(e.jsModuleRuntime=[]),e.wasmSymbols||(e.wasmSymbols=[]),e.wasmNative||(e.wasmNative=[]),e.icu||(e.icu=[]),e.modulesAfterConfigLoaded||(e.modulesAfterConfigLoaded=[]),e.modulesAfterRuntimeReady||(e.modulesAfterRuntimeReady=[]),e.satelliteResources||(e.satelliteResources={}),e.extensions||(e.extensions={}),e.vfs||(e.vfs=[]),e.appsettings||(e.appsettings=[])}(e.resources),e.environmentVariables||(e.environmentVariables={}),e.runtimeOptions||(e.runtimeOptions=[]),e.runtimeConfig?e.runtimeConfig.runtimeOptions?e.runtimeConfig.runtimeOptions.configProperties||(e.runtimeConfig.runtimeOptions.configProperties={}):e.runtimeConfig.runtimeOptions={configProperties:{}}:e.runtimeConfig={runtimeOptions:{configProperties:{}}}}const T={creatingRuntime:!1,nativeReady:!1,dotnetReady:!1,exitCode:void 0,exitReason:void 0,originalOnAbort:void 0,originalOnExit:void 0,onExitListeners:[]};function S(){return void 0!==T.exitCode}function k(){return T.dotnetReady&&!S()}function O(e){T.onExitListeners.push(e)}function C(e){T.originalOnExit&&T.originalOnExit(e),U(e,T.exitReason)}function j(e){T.originalOnAbort&&T.originalOnAbort(e||T.exitReason),U(1,e||T.exitReason)}function U(e,o){const r=o&&"object"==typeof o;e=r&&"number"==typeof o.status?o.status:void 0===e?-1:e;const a=r&&"string"==typeof o.message?o.message:""+o;o=r?o:function(e,t){const o=u.getExitStatus(),n="function"==typeof o?new o(e):new Error("Exit with code "+e+" "+t);return n.message=t,n.toString=()=>t,n}(e,a),o.status=e,o.message||(o.message=a);const l=!!o.silent,c=S();let d;d="function"==typeof o.getManageStack&&k()?o.getManageStack():o.stack||(new Error).stack||"",o.silent=!0;let m=!0;if(c||T.exitReason)l||n.debug(`dotnet.js exit() called after previous exit: ${a} ${d}`);else{T.exitReason=o;try{if(i&&i.abortInteropTimers&&i.abortInteropTimers(),u&&u.abortBackgroundTimers&&u.abortBackgroundTimers(),t.onAbort===j&&(t.onAbort=T.originalOnAbort),t.onExit===C&&(t.onExit=T.originalOnExit),T.creatingRuntime&&n.info(`Aborting startup, reason: ${o}`),!l){0!==T.onExitListeners.length||T.dotnetReady||(n.error("Exiting during runtime startup: ",a),n.debug(()=>d));for(const t of T.onExitListeners)try{t(e,o,l)||(m=!1)}catch{}}T.creatingRuntime&&s.abortStartup(o)}catch(e){n.warn("dotnet.js exit() failed: ",e)}T.exitCode=e,m&&L(e,o)}throw o}function L(e,o){throw T.dotnetReady&&(t.runtimeKeepalivePop(),u&&u.abortPosix&&u.abortPosix(e,o,T.dotnetReady)),0===e&&y||(v&&"function"==typeof h.quit&&h.quit(e),g&&globalThis.process&&"function"==typeof globalThis.process.exit&&(globalThis.process.exitCode=e,globalThis.process.exit(e))),o}const M=Symbol.for("wasm promise control");function $(e,t){let o=null;const n=new Promise((n,r)=>{o={isDone:!1,promise:null,resolve:t=>{o.isDone||(o.isDone=!0,n(t),e&&e())},reject:e=>{o.isDone||(o.isDone=!0,r(e),t&&t())},propagateFrom:e=>{e.then(o.resolve).catch(o.reject)}}});return o.promise=n,n[M]=o,o}function D(e){return e[M]}function N(e){return void 0!==e[M]}function z(e){return e.catch(I),e}function I(){}function W(e){return new Promise(t=>setTimeout(t,e))}const B=/*! webpackIgnore: true */import.meta.url,F=B.indexOf("?"),_=F>0?B.substring(F):"",V=(J=B.replace(/\\/g,"/").replace(/[?#].*/,"")).slice(0,J.lastIndexOf("/"))+"/";var J;function H(e,t=!1){let o;return o=K(e)?e:globalThis.URL?new globalThis.URL(e,V).href:V+e,t&&(o+=_),o}const q=/^[a-zA-Z][a-zA-Z\d+\-.]*?:\/\//,G=/[a-zA-Z]:[\\/]/;function K(e){return g||v?e.startsWith("/")||e.startsWith("\\")||-1!==e.indexOf("///")||G.test(e):q.test(e)}function Z(e){return r.check("string"==typeof e,"url must be a string"),!K(e)&&0!==e.indexOf("./")&&0!==e.indexOf("../")&&globalThis.URL&&globalThis.document&&globalThis.document.baseURI?new URL(e,globalThis.document.baseURI).href:e}let Q,Y,X=!1;async function ee(e,t,o){try{if(g){const n=e.startsWith("file://");if(!n&&X)return globalThis.fetch(e,t||{credentials:"same-origin"});n&&(e=Y.fileURLToPath(e));const r=await Q.promises.readFile(e);return te(e,r,{status:200,statusText:"OK",headers:{"Content-Length":r.byteLength.toString(),"Content-Type":o||"application/octet-stream"}})}if(X)return globalThis.fetch(e,t||{credentials:"same-origin"});if("function"==typeof read){const t=o&&(o.startsWith("application/json")||o.startsWith("text/plain")),n=read(e,t?"utf8":"binary");return te(e,n,{status:200,statusText:"OK",headers:{"Content-Length":t?n.length:n.byteLength.toString(),"Content-Type":o||"application/octet-stream"}})}}catch(t){return te(e,null,{status:500,statusText:"ERR28: "+t,headers:{}})}throw new Error("No fetch implementation available")}function te(e,t,o){if("function"==typeof globalThis.Response){const n=new Response(t,o);if(void 0===n.url)try{Object.defineProperty(n,"url",{value:e})}catch{}return n}return{ok:null!==t&&200===o.status,headers:{...o.headers,get:e=>o.headers[e]||null},url:e,arrayBuffer:()=>(r.check(null!==t&&t instanceof ArrayBuffer,"Response body is not a ArrayBuffer."),Promise.resolve(t)),json:()=>(r.check(null!==t&&"string"==typeof t,"Response body is not a string."),Promise.resolve(JSON.parse(t))),text:()=>{if("string"!=typeof t&&void 0!==globalThis.TextDecoder){const e=new globalThis.TextDecoder("utf-8");return Promise.resolve(e.decode(t||new Uint8Array))}return r.check(null!==t&&"string"==typeof t,"Response body is not a string."),Promise.resolve(t)}}}const oe=new Map;function ne(){return[...oe.keys()].sort((e,t)=>e===t?0:"appsettings.json"===e?-1:"appsettings.json"===t?1:e.localeCompare(t))}function re(e){return oe.get(e)}let se,ie,ae=0,le=0,ce=0;const ue=new Set;let de;const me=$(),fe={received:$(),pending:0,sealed:!1},pe=z(fe.received.promise);function he(e){return r.check(!fe.sealed,"Cannot track a startup download after sealing"),++fe.pending,e.then(()=>{--fe.pending,fe.sealed&&0===fe.pending&&fe.received.resolve()},fe.received.reject),e}const ge=$(()=>{m(e)});async function be(e){return ye(e)}async function ye(e){const t=e;let o=await e.moduleExports;if(o&&(e.moduleExports=o),ce++,!o){if(t.name&&!e.resolvedUrl&&(e.resolvedUrl=H(t.name,!0)),t.behavior="js-module-dotnet","function"==typeof ie){const o=Be[t.behavior];r.check(o,`Unsupported asset behavior: ${t.behavior}`);const n=ie(o,t.name,e.resolvedUrl,t.hash??"",t.behavior);r.check("string"==typeof n,"loadBootResourceCallback for JS modules must return string URL"),e.resolvedUrl=Z(n)}if(!e.resolvedUrl)throw new Error("Invalid config, resources is not set");o=await import(e.resolvedUrl),e.moduleExports=o}return Ie(t),o}async function ve(e){const t=await ye(e),o=e.name||e.resolvedUrl||"unknown";try{return"function"==typeof t.onRuntimeConfigLoaded&&await t.onRuntimeConfigLoaded(R),t}catch(e){const t=e instanceof Error?e.message:String(e);throw new Error(`Failed to invoke 'onRuntimeConfigLoaded' on library initializer '${o}': ${t}`,{cause:e})}}async function we([e,t]){const n=await t,r=e.name||e.resolvedUrl||"unknown";try{"function"==typeof n.onRuntimeReady&&await n.onRuntimeReady(o)}catch(e){const t=e instanceof Error?e.message:String(e);throw new Error(`Failed to invoke 'onRuntimeReady' on library initializer '${r}': ${t}`,{cause:e})}}async function Re(e,t){r.check(de,"Main Wasm download was not initialized");const n=de;let s,i;de=void 0;try{i=await n,s=await WebAssembly.instantiate(i,e)}catch(e){throw o.exit(1,e),e}t(s,i)}async function Ae(e){return"function"==typeof WebAssembly.compileStreaming&&"function"==typeof globalThis.Response&&e instanceof globalThis.Response&&"application/wasm"===e.headers?.get?.("Content-Type")?WebAssembly.compileStreaming(e):WebAssembly.compile(await e.arrayBuffer())}async function Ee(e){const t=e;let o;try{ce++,t.name&&!e.resolvedUrl&&(e.resolvedUrl=H(t.name)),t.behavior="icu",o=await he(Ue(t))}finally{Ie(t)}o&&(await ge.promise,a.loadIcuData(o))}function xe(e){return Pe(e,!0)}async function Pe(e,t=!1){const o=e;ce++,r.check(o.virtualPath,"Assembly asset must have virtualPath");const n=o.culture?`${o.culture}/${o.name}`:o.name;n&&!e.resolvedUrl&&(e.resolvedUrl=H(n));const s=o.virtualPath?.endsWith(".wasm")??!1;We(o),s?await async function(e,t){try{e.behavior="webcil";const o=async function(e){try{const t=await Le(e);if(!t||!1===t.ok)throw new Error(`Failed to load Webcil module '${e.virtualPath}'. HTTP status: ${t?.status} ${t?.statusText}`);return await Ae(t)}finally{ze(e)}}(e),n=await(t?he(o):o);await ge.promise;const r=c.getWasmMemory();await a.instantiateWebcilModule(n,r,e.virtualPath,e.tableSize,e.payloadSize)}finally{Ie(e)}}(o,t):await async function(e,t){const o=e.virtualPath;let n;e.behavior="assembly";try{const o=Ue(e);n=await(t?he(o):o)}finally{Ie(e)}await ge.promise,n&&a.registerDllBytes(n,o,e.shortName)}(o,t)}async function Te(e){const t=e;let o;try{ce++,r.check(t.virtualPath,"PDB asset must have virtualPath"),t.name&&!e.resolvedUrl&&(e.resolvedUrl=H(t.name)),t.behavior="pdb",t.isOptional=t.isOptional||R.ignorePdbLoadErrors,We(t),o=await Ue(t)}finally{Ie(t)}o&&(await ge.promise,a.registerPdbBytes(o,t.virtualPath,t.shortName))}async function Se(e){const t=e;let o;try{ce++,t.name&&!e.resolvedUrl&&(e.resolvedUrl=H(t.name)),t.behavior="vfs",o=await he(Ue(t))}finally{Ie(t)}o&&(await ge.promise,a.installVfsFile(o,e))}async function ke(e){const t=Object.assign(e,{behavior:"appsettings",cache:"no-cache",useCredentials:!0});try{ce++,e.resolvedUrl??(e.resolvedUrl=H(e.name));const o=await he(Ue(t));o&&(function(e,t){oe.set(e,t)}(e.virtualPath,o),e.loadIntoVfs&&(await ge.promise,a.installVfsFile(o.slice(),e)))}finally{Ie(t)}}async function Oe(e){const t=R.resources?.satelliteResources;if(!t)return;const o=[];for(const n of e)if(Object.prototype.hasOwnProperty.call(t,n))for(const e of t[n])e.culture=n,o.push(Pe(e));await Promise.all(o)}function Ce(e){return e.substring(e.lastIndexOf("/")+1)}async function je(e){const t=R.resources?.lazyAssembly;if(!t)throw new Error("No assemblies have been marked as lazy-loadable. Use the 'BlazorWebAssemblyLazyLoad' item group in your project file to enable lazy loading an assembly.");let o=e;if(e.endsWith(".dll")?o=e.substring(0,e.length-4):e.endsWith(".wasm")&&(o=e.substring(0,e.length-5)),ue.has(o))return!1;const n=o+".dll",r=o+".wasm";let s=null;for(const e of t){const t=Ce(e.virtualPath);if(t===n||t===r){s=e;break}}if(!s)throw new Error(`${e} must be marked with 'BlazorWebAssemblyLazyLoad' item group in your project file to allow lazy-loading.`);if(await Pe(s),ue.add(o),0!==R.debugLevel){const e=o+".pdb",n=R.resources?.pdb;let r;if(n)for(const t of n)if(Ce(t.virtualPath)===e){r=t;break}if(!r)for(const o of t)if(Ce(o.virtualPath)===e){r=o;break}r&&await Te(r)}return!0}async function Ue(e){let t;r.check(e&&e.resolvedUrl,"Bad asset.resolvedUrl");try{t=await Le(e)}catch(t){const o=t instanceof Error?t.message:String(t);throw new Error(`Failed to load resource '${e.name}' from '${e.resolvedUrl}': ${o}`,{cause:t})}if(!t.ok){if(e.isOptional)return n.warn(`Optional resource '${e.name}' failed to load from '${e.resolvedUrl}'. HTTP status: ${t.status} ${t.statusText}`),null;throw new Error(`Failed to load resource '${e.name}' from '${e.resolvedUrl}'. HTTP status: ${t.status} ${t.statusText}`)}const o=await(e.buffer||t.arrayBuffer());return new Uint8Array(o)}function Le(e){if(v||g||e.resolvedUrl&&-1!==e.resolvedUrl.indexOf("file://"))return Ne(e);const t="dotnetwasm"===e.behavior&&"force-cache"===e.cache;return!R.enableDownloadRetry||_e[e.behavior]&&!t?$e(e):async function(e){let t;t=await r();const o="force-cache"===e.cache;if(t.ok||e.isOptional||!o&&Me.has(t.status))return t;if(o&&(e.cache="reload"),await me.promise,429===t.status&&await W(100),n.debug(`Retrying download '${e.name}'`),t=await r(),t.ok||Me.has(t.status))return t;if(await W(100),n.debug(`Retrying download (2) '${e.name}' after delay`),t=await r(),t.ok)return t;throw new Error(`Failed to load resource '${e.name}' from '${e.resolvedUrl}' after multiple attempts. Last HTTP status: ${t.status} ${t.statusText}`);async function r(){let t;try{t=await $e(e),t||(t=te(e.resolvedUrl,null,{status:404,statusText:"No response"}))}catch(o){t=te(e.resolvedUrl,null,{status:500,statusText:o.message||"Exception during fetch"})}return t}}(e)}z(ge.promise);const Me=new Set([400,401,403,404,405,406,409,410,411,413,414,415,422,426,501,505]);async function $e(e){for(;se&&!e.priority;)await se.promise;try{!function(e){e.inprogress=!0,++ae,ae===R.maxParallelDownloads&&(n.debug("Throttling further parallel downloads"),se=$())}(e);const t=Ne(e),o=await t;r.check(o,"Bad response in loadResourceThrottle");const s=o.ok&&("force-cache"===e.cache||"reload"===e.cache)&&"vfs"!==e.behavior&&"symbols"!==e.behavior;if(s&&"0"===o.headers.get("Content-Length"))throw new Error(`Failed to load resource '${e.name}': empty response`);if(!Ve[e.behavior]){const t=await o.arrayBuffer();if(s&&0===t.byteLength)throw new Error(`Failed to load resource '${e.name}': empty response`);o.ok&&(e.buffer=t)}return o.ok&&Je[e.behavior]||De(e),o}catch(t){throw De(e),t}}function De(e){if(r.check(e.inprogress,"Asset is not in progress in finishThrottling"),e.inprogress=!1,--ae,se&&ae==R.maxParallelDownloads-1){n.debug("Resuming more parallel downloads");const e=se;se=void 0,e.resolve()}}async function Ne(e){const t=Fe[e.behavior];if(r.check(t,`Unsupported asset behavior: ${e.behavior}`),e.buffer){const o=await e.buffer;return te(e.resolvedUrl,o,{status:200,statusText:"OK",headers:{"Content-Length":o.byteLength.toString(),"Content-Type":t}})}if(e.pendingDownload)return e.pendingDownload.response;if("function"==typeof ie){const t=Be[e.behavior];r.check(t,`Unsupported asset behavior: ${e.behavior}`);const o=ie(t,e.name,e.resolvedUrl,e.hash??"",e.behavior);if("string"==typeof o)e.resolvedUrl=Z(o);else if(null!==o&&"object"==typeof o)return o}r.check(e.resolvedUrl,"Bad asset.resolvedUrl");const o={};return e.cache?o.cache=e.cache:R.disableNoCacheFetch||(o.cache="no-cache"),e.useCredentials?o.credentials="include":!R.disableIntegrityCheck&&e.hash&&(o.integrity=e.hash),n.debug(`Attempting to download '${function(e){const t=e.indexOf("?");return t>=0?e.substring(0,t):e}(e.resolvedUrl)}'`),ee(e.resolvedUrl,o,t)}function ze(e){e.inprogress&&De(e)}function Ie(e){ze(e),++le,p.downloadResourceProgress?.(le,ce),e.buffer=null,e.pendingDownload=void 0}function We(e){r.check(e.virtualPath,"Asset must have virtualPath"),e.isCompositeImage||(e.virtualPath=e.virtualPath.replace(/\.wasm$/,".dll")),e.virtualPath=e.virtualPath.startsWith("/")?e.virtualPath:e.culture?`${w}${e.culture}/${e.virtualPath}`:w+e.virtualPath,e.shortName=e.virtualPath.startsWith(w)?e.virtualPath.substring(1):e.virtualPath.substring(e.virtualPath.lastIndexOf("/")+1)}const Be={resource:"assembly",assembly:"assembly",pdb:"pdb",icu:"globalization",vfs:"configuration",appsettings:"configuration",manifest:"manifest",symbols:"pdb",dotnetwasm:"dotnetwasm",webcil:"assembly","js-module-dotnet":"dotnetjs","js-module-native":"dotnetjs","js-module-runtime":"dotnetjs"},Fe={resource:"application/octet-stream",assembly:"application/octet-stream",pdb:"application/octet-stream",icu:"application/octet-stream",vfs:"application/octet-stream",appsettings:"application/json",manifest:"application/json",symbols:"text/plain; charset=utf-8",dotnetwasm:"application/wasm",webcil:"application/wasm"},_e={dotnetwasm:1,symbols:1},Ve={dotnetwasm:1,symbols:1,webcil:1},Je={dotnetwasm:1,webcil:1};function He(e){if(!y)return;const t=globalThis.document,o=t?.head;if(t&&o)for(const n of e)if(!n.resolvedUrl&&n.name&&(n.resolvedUrl=H(n.name,!0)),n.resolvedUrl){const e=t.createElement("link");e.rel="prefetch",e.href=n.resolvedUrl,e.as="script",o.appendChild(e)}}async function qe(e,t,o,n){if("function"==typeof ie&&n&&o){const r=Be[n];if(r){const s=ie(r,o,e,t??"",n);if("string"==typeof s)e=Z(s);else if(null!=s&&"object"==typeof s){const e=await s;return void("function"==typeof e?.arrayBuffer&&await e.arrayBuffer())}}}const r={};"appsettings"===n&&(r.cache="no-cache",r.credentials="include"),R.disableNoCacheFetch||(r.cache="no-cache"),!R.disableIntegrityCheck&&t&&(r.integrity=t);const s=await ee(e,r);s.ok&&await s.arrayBuffer()}const Ge=$();let Ke,Ze="none",Qe=!1,Ye=!1,Xe=[];async function et(o,s=!1){if(!R.resources||!R.resources.coreAssembly||!R.resources.coreAssembly.length)throw new Error("Invalid config, resources is not set");try{if(T.creatingRuntime=!0,o){if(Ke&&await Ke.promise,"intoMemory"===Ze||s&&"cacheOnly"===Ze)return;Ke=$()}if(Qe&&!o){t.runtimeKeepalivePush(),await nt(),await(p.dotnetReady?.());const e=lt(R.resources.modulesAfterRuntimeReady).map(e=>[e,ye(e)]);return void await Promise.all([...Xe,...e].map(we))}const a=R.resources;let l=[];if(!Ye){await async function(){if(r.check(await(async()=>{try{return new WebAssembly.Module(Uint8Array.from(atob("AGFzbQEAAAABBAFgAAADAgEAChABDgACaR9AAQMAAAsACxoL"),e=>e.codePointAt(0))),!0}catch(e){return!1}})(),"This browser/engine doesn't support WASM exception handling. Please use a modern version. See also https://learn.microsoft.com/aspnet/core/blazor/supported-platforms"),r.check(await(async()=>WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11])))(),"This browser/engine doesn't support WASM SIMD. Please use a modern version. See also https://learn.microsoft.com/aspnet/core/blazor/supported-platforms"),g){const e=parseInt(h.process.versions.node.split(".")[0],10);r.check(e>=18,`Node.js version ${h.process.versions.node} is not supported. Please use Node.js 18 or later.`)}else if(v&&"function"==typeof h.version&&h.d8){const e=h.version(),t=parseInt(e.split(".")[0],10);r.check(t>=14,"This V8 shell is too old. Please use a modern version.")}}();for(const e of[...p.configLoaded])await e(R);E(),l=lt(a.modulesAfterConfigLoaded).map(e=>[e,ve(e)]),await Promise.all(l.map(([,e])=>e)),t.out||(t.out=console.log.bind(console)),t.err||(t.err=console.error.bind(console)),t.print||(t.print=t.out),t.printErr||(t.printErr=t.err),await async function(){g&&(await async function(){return g&&!Q&&(Q=await import(/*! webpackIgnore: true */"fs")),Q}(),await async function(){return g&&!Y&&(Y=await import(/*! webpackIgnore: true */"node:url")),Y}()),X="function"==typeof globalThis.fetch,X||(globalThis.fetch=ee)}(),Ye=!0,Xe=l}const c=(i=R,(i.resources?.appsettings?.length?i.resources.appsettings:(i.appsettings||[]).map(e=>({name:e,virtualPath:e.substring(e.lastIndexOf("/")+1),loadIntoVfs:!0}))).filter(e=>"appsettings.json"===e.virtualPath||e.virtualPath===`appsettings.${i.applicationEnvironment}.json`));if(o&&s)return await async function(e){const t=R.resources;if(!t)return;const o=R.maxParallelDownloads??16,n=[],r=[];function s(e,t){!e.resolvedUrl&&e.name&&(e.resolvedUrl=H(e.name)),e.resolvedUrl&&e.name&&r.push({url:e.resolvedUrl,hash:e.hash,name:e.name,behavior:t})}if(t.coreAssembly&&t.coreAssembly.forEach(e=>s(e,"assembly")),t.assembly&&t.assembly.forEach(e=>s(e,"assembly")),t.vfs&&t.vfs.forEach(e=>s(e,"vfs")),e&&e.forEach(e=>s(e,"appsettings")),t.icu&&t.icu.forEach(e=>s(e,"icu")),t.wasmNative&&t.wasmNative.forEach(e=>s(e,"dotnetwasm")),t.corePdb&&t.corePdb.forEach(e=>s(e,"pdb")),t.pdb&&t.pdb.forEach(e=>s(e,"pdb")),t.wasmSymbols&&t.wasmSymbols.forEach(e=>s(e,"symbols")),R.loadAllSatelliteResources&&t.satelliteResources)for(const e of Object.keys(t.satelliteResources))for(const o of t.satelliteResources[e])!o.resolvedUrl&&o.name&&(o.resolvedUrl=H(`${e}/${o.name}`)),s(o,"assembly");He([...t.jsModuleNative||[],...t.jsModuleRuntime||[],...t.jsModuleDiagnostics||[],...t.modulesAfterConfigLoaded||[],...t.modulesAfterRuntimeReady||[]]);let i=0;async function a(){for(;i<r.length;){const e=r[i++];try{await qe(e.url,e.hash,e.name,e.behavior)}catch{}}}const l=Math.min(o,r.length);for(let e=0;e<l;e++)n.push(a());await Promise.all(n)}(c),Ze="cacheOnly",void Ke?.resolve(void 0);a.jsModuleDiagnostics&&a.jsModuleDiagnostics.length>0&&((await be(a.jsModuleDiagnostics[0])).dotnetInitializeModule(e),a.wasmSymbols&&a.wasmSymbols.length>0&&await async function(e){const t=e;let o;try{ce++,t.name&&!e.resolvedUrl&&(e.resolvedUrl=H(t.name)),t.behavior="symbols",t.isOptional=t.isOptional||R.ignorePdbLoadErrors,o=await async function(e){let t;r.check(e&&e.resolvedUrl,"Bad asset.resolvedUrl");try{t=await Le(e)}catch(t){const o=t instanceof Error?t.message:String(t);throw new Error(`Failed to load resource '${e.name}' from '${e.resolvedUrl}': ${o}`,{cause:t})}if(!t.ok){if(e.isOptional)return n.warn(`Optional resource '${e.name}' failed to load from '${e.resolvedUrl}'. HTTP status: ${t.status} ${t.statusText}`),null;throw new Error(`Failed to load resource '${e.name}' from '${e.resolvedUrl}'. HTTP status: ${t.status} ${t.statusText}`)}return t.text()}(t)}finally{Ie(t)}d.installNativeSymbols(o||"")}(a.wasmSymbols[0]));const u=he(be(a.jsModuleNative[0])),m=he(be(a.jsModuleRuntime[0]));he(function(e){ce++;const t=e;if(t.name&&!e.resolvedUrl&&(e.resolvedUrl=H(t.name)),t.behavior="dotnetwasm",t.priority=!0,!e.resolvedUrl)throw new Error("Invalid config, resources is not set");return de=async function(e){try{const t=await Le(e);if(!t||!1===t.ok)throw new Error(`Failed to load WebAssembly module. HTTP status: ${t?.status} ${t?.statusText}`);return y&&"application/wasm"!==t.headers?.get?.("Content-Type")&&n.warn('WebAssembly resource does not have the expected content type "application/wasm", so falling back to slower ArrayBuffer compilation.'),await Ae(t)}finally{Ie(e)}}(t),de}(a.wasmNative[0]));const f=at(a.coreAssembly,xe),b=function(){if(R.resources?.icu&&"invariant"!==R.globalizationMode){const e=R.applicationCulture||(y?globalThis.navigator&&globalThis.navigator.languages&&globalThis.navigator.languages[0]:Intl.DateTimeFormat().resolvedOptions().locale);R.applicationCulture||(R.applicationCulture=e),e&&void 0===R.environmentVariables.LANG&&(R.environmentVariables.LANG=`${e}.UTF-8`);const t=R.resources.icu;let o=null;if("custom"===R.globalizationMode){if(t.length>=1)return t[0].name}else e&&"all"!==R.globalizationMode?"sharded"===R.globalizationMode&&(o=function(e){const t=e.split("-")[0];return"en"===t||["fr","fr-FR","it","it-IT","de","de-DE","es","es-ES"].includes(e)?"icudt_EFIGS.dat":["zh","ko","ja"].includes(t)?"icudt_CJK.dat":"icudt_no_CJK.dat"}(e)):o="icudt.dat";if(o)for(let e=0;e<t.length;e++){const n=t[e];if(n.virtualPath===o)return n.name}}return R.globalizationMode="invariant",R.environmentVariables.DOTNET_SYSTEM_GLOBALIZATION_INVARIANT="1",null}(),w=at(a.icu,Ee,e=>e.name===b),A=at(a.assembly,xe),x=R.loadAllSatelliteResources&&a.satelliteResources?Oe(Object.keys(a.satelliteResources)):Promise.resolve(),P=at(a.vfs,Se),S=at(c,ke);fe.sealed=!0,0===fe.pending&&fe.received.resolve();const k=0!=R.debugLevel,O=at(a.corePdb,Te,()=>k),C=at(a.pdb,Te,()=>k);me.resolve();let j=[];o?He(lt(a.modulesAfterRuntimeReady)):j=lt(a.modulesAfterRuntimeReady).map(e=>[e,z(ye(e))]);const U=Promise.all([f,P,S,w]),L=async function(o,n,r,s){const i=await o;ot();const a=i.dotnetInitializeModule(e);ge.propagateFrom(a);const l=await n;ot();const c=l.dotnetInitializeModule(e);return await ge.promise,T.nativeReady=!0,await r,ot(),s||(t.runtimeKeepalivePush(),await nt()),{runtimeModuleReady:c}}(u,m,U,o),[{runtimeModuleReady:M}]=await Promise.all([L,U,pe,A,x,C,O]);if(await M,r.check(le===ce,`Not all assets were downloaded. Downloaded ${le} out of ${ce}`),o)return Ze="intoMemory",Qe=!0,void Ke?.resolve(void 0);await(p.dotnetReady?.()),await Promise.all([...l,...j].map(we))}catch(e){Ke?.reject(e),U(1,e)}finally{T.creatingRuntime=!1}var i}function tt(e){T.creatingRuntime&&ge.reject(e)}function ot(){if(S())throw T.exitReason}async function nt(){r.check(!T.dotnetReady,"CoreCLR should be initialized just once");const e=a.initializeCoreCLR();if(0!=e){const t=new Error("Failed to initialize CoreCLR");Ge.reject(t),U(e,t)}T.dotnetReady=!0}function rt(e){Ge.resolve(e)}function st(e){Ge.reject(e)}function it(){return Ge.promise}function at(e,t,o){if(!e)return Promise.resolve([]);const n=o?e.filter(o):e;return Promise.all(n.map(t))}function lt(e){return e||[]}let ct=[];async function ut(e,t){const o=[...R.resources?.modulesAfterConfigLoaded??[],...R.resources?.modulesAfterRuntimeReady??[]],n=[];for(const r of o)n.push(dt(r,e,t));await Promise.all(n)}async function dt(e,t,o){try{const n=await e.moduleExports;n&&(e.moduleExports=n),n&&"function"==typeof n[t]&&await n[t](...o)}catch(o){const r=e.name||e.resolvedUrl||"unknown",s=o instanceof Error?o.message:String(o),i=new Error(`Failed to invoke '${t}' on library initializer '${r}': ${s}`,{cause:o});throw n.warn(i.message),U(1,i),i}}function mt(e,t){if(!e)throw new Error(`Assert failed: ${t}`)}function ft(e,t){if(!e){const e=t();throw new Error(`Assert failed: ${e}`)}}const pt="DOTNET: ";function ht(e,...t){R.diagnosticTracing&&("function"==typeof e&&(e=e()),console.debug(pt+e,...t))}function gt(e,...t){console.info(pt+e,...t)}function bt(e,...t){console.warn(pt+e,...t)}function yt(e,t){t&&"object"==typeof t&&t.silent||console.error(pt+e,vt(t))}function vt(e){let t,o="unknown exception";return e&&("object"==typeof e&&void 0===e.status&&(t=void 0!==e.stack?e.stack+"":(new Error).stack+""),o=e.message?e.message:"function"==typeof e.toString?e.toString():e+"",t?t.startsWith(o)?o=wt(t):o+="\n"+wt(t):o=wt(o)),o}function wt(e){return d.symbolicateStackTrace?d.symbolicateStackTrace(e):e}!function(){const e={INTERNAL:{getAppSettingsFiles:ne,getAppSettingsBytes:re},Module:{},runtimeId:void 0,runtimeBuildInfo:{productVersion:"12.0.0",gitHash:"4bde57931eb354b329a8f8da7078d07c5045c11a",buildConfiguration:"Release",wasmEnableThreads:!1,wasmEnableSIMD:!0,wasmEnableExceptionHandling:!0},getConfig:A,exit:U,invokeLibraryInitializers:ut},o=[e,[],R,void 0,void 0,void 0,void 0,void 0,void 0,void 0],i={getRunMainPromise:it,rejectRunMainPromise:st,resolveRunMainPromise:rt,createPromiseCompletionSource:$,isControllablePromise:N,getPromiseCompletionSource:D,isExited:S,isRuntimeRunning:k,addOnExitListener:O,abortStartup:tt,quitNow:L,exit:U,normalizeException:vt,fetchSatelliteAssemblies:Oe,fetchLazyAssembly:je};Object.assign(s,i);const a={debug:ht,info:gt,warn:bt,error:yt};Object.assign(n,a);const l={check:mt,fastCheck:ft};Object.assign(r,l);const c={instantiateWasm:Re};Object.assign(e.Module,c),o[3]=function(e,t,o){return[e.debug,e.info,e.warn,e.error,t.check,t.fastCheck,o.resolveRunMainPromise,o.rejectRunMainPromise,o.getRunMainPromise,o.createPromiseCompletionSource,o.isControllablePromise,o.getPromiseCompletionSource,o.isExited,o.isRuntimeRunning,o.addOnExitListener,o.abortStartup,o.quitNow,o.exit,o.normalizeException,o.fetchSatelliteAssemblies,o.fetchLazyAssembly]}(n,r,s),m(o,f),T.originalOnAbort=t.onAbort,T.originalOnExit=t.onExit,t.onAbort=j,t.onExit=C}(),await async function(){if(v&&"function"!=typeof globalThis.atob){const e="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";globalThis.atob=t=>{const o=String(t).replace(/=+$/,"");let n="";for(let t=0,r=0,s=0;s<o.length;s++){const i=e.indexOf(o.charAt(s));-1!==i&&(r=t%4?64*r+i:i,t++%4&&(n+=String.fromCharCode(255&r>>(-2*t&6))))}return n}}if(g){if(globalThis.crypto||(globalThis.crypto={}),!globalThis.crypto.getRandomValues){let e;try{e=await import(/*! webpackIgnore: true */"node:crypto")}catch(e){}if(e){if(e.webcrypto)globalThis.crypto=e.webcrypto;else if(e.randomBytes){const t=t=>{t&&t.set(e.randomBytes(t.length))};globalThis.crypto.getRandomValues=t}}else globalThis.crypto.getRandomValues=()=>{throw new Error("Using node without crypto support. To enable current operation, either provide polyfill for 'globalThis.crypto.getRandomValues' or enable 'node:crypto' module.")}}globalThis.performance||(globalThis.performance=(await import(/*! webpackIgnore: true */"perf_hooks")).performance)}}();const Rt=new class{withConfig(e){return x(e),this}withConfigSrc(e){return this}withApplicationArguments(...e){return ct=e,this}withEnvironmentVariable(e,t){return x({environmentVariables:{[e]:t}}),this}withEnvironmentVariables(e){return x({environmentVariables:e}),this}withVirtualWorkingDirectory(e){return x({virtualWorkingDirectory:e}),this}withDiagnosticTracing(e){return x({diagnosticTracing:e}),this}withDebugging(e){return x({debugLevel:e}),this}withMainAssembly(e){return x({mainAssemblyName:e}),this}withApplicationArgumentsFromQuery(){if(!globalThis.window)throw new Error("Missing window to the query parameters from");if(void 0===globalThis.URLSearchParams)throw new Error("URLSearchParams is supported");const e=new URLSearchParams(globalThis.window.location.search).getAll("arg");return this.withApplicationArguments(...e)}withApplicationEnvironment(e){return x({applicationEnvironment:e}),this}withApplicationCulture(e){return x({applicationCulture:e}),this}withDownloadResourceProgress(e){return p.downloadResourceProgress=e,this}withConfigLoaded(e){return e&&p.configLoaded.push(e),this}withDotnetReady(e){return p.dotnetReady=e,this}withResourceLoader(e){return ie=e,this}withModuleConfig(e){return Object.assign(t,function(e){const t=e;if(!t||void 0===t.onConfigLoaded&&void 0===t.onDotnetReady&&void 0===t.onDownloadResourceProgress)return e;const{onConfigLoaded:o,onDotnetReady:n,onDownloadResourceProgress:r,...s}=e;return void 0!==o&&(p.configLoaded=[o]),void 0!==n&&(p.dotnetReady=n),void 0!==r&&(p.downloadResourceProgress=r),s}(e)),this}async download(e){try{return E(),et(!0,e??!1)}catch(e){throw U(1,e),e}}async create(){try{return E(),await et(!1),this.dotnetApi=o,this.dotnetApi}catch(e){throw U(1,e),e}}run(){return this.runMain()}async runMain(){try{return this.dotnetApi?E():await this.create(),this.dotnetApi.runMain(R.mainAssemblyName,ct)}catch(e){throw U(1,e),e}}async runMainAndExit(){try{return this.dotnetApi?E():await this.create(),this.dotnetApi.runMainAndExit(R.mainAssemblyName,ct)}catch(e){throw U(1,e),e}}};Rt.withConfig(/*json-start*/{
  "mainAssemblyName": "BenchViewer",
  "resources": {
    "hash": "sha256-xHg7CZizgGY/O78wBCCP6jalbk6JcXwTjAUO2vE3SCY=",
    "jsModuleNative": [
      {
        "name": "dotnet.native.3z7h2ig24i.js"
      }
    ],
    "jsModuleRuntime": [
      {
        "name": "dotnet.runtime.gjc6juu5ti.js"
      }
    ],
    "wasmNative": [
      {
        "name": "dotnet.native.g8yyzg5lgy.wasm",
        "hash": "sha256-MEt9quXL23X+bTvJqQpQgyryTf7dZzPuFpBf+kCz9Ws=",
        "cache": "force-cache"
      }
    ],
    "icu": [
      {
        "virtualPath": "icudt_CJK.dat",
        "name": "icudt_CJK.5lgyv9xn0b.dat",
        "hash": "sha256-eZuX0pntrUwNrAmFCMwpxJjFA3/Myi/rW2x9mEZ+Mbg=",
        "cache": "force-cache"
      },
      {
        "virtualPath": "icudt_EFIGS.dat",
        "name": "icudt_EFIGS.xyuimhy3ww.dat",
        "hash": "sha256-SQcxb+bdx2UXUCU9tFdOWCr4Ctk64xghCnr0JGLWWKQ=",
        "cache": "force-cache"
      },
      {
        "virtualPath": "icudt_no_CJK.dat",
        "name": "icudt_no_CJK.h0en30vv0c.dat",
        "hash": "sha256-T8YllylpxyWp9Aq4AiF+BMAxKXqYyzWB9RA5RqY19vs=",
        "cache": "force-cache"
      }
    ],
    "coreAssembly": [
      {
        "payloadSize": 2126928,
        "virtualPath": "System.Private.CoreLib.wasm",
        "name": "System.Private.CoreLib.58utlbdy1l.wasm",
        "hash": "sha256-Rc9xpkeZIA9Joawi0NnunYEAeqAo8jvXSrMlr9GWjbc=",
        "cache": "force-cache"
      }
    ],
    "assembly": [
      {
        "payloadSize": 260688,
        "virtualPath": "Microsoft.AspNetCore.Components.wasm",
        "name": "Microsoft.AspNetCore.Components.thuu1ib9j0.wasm",
        "hash": "sha256-4Q44M3lg20ZoI19ooofebMk7ikVpw/5DAKnWIPIvGY8=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 66128,
        "virtualPath": "Microsoft.AspNetCore.Components.Web.wasm",
        "name": "Microsoft.AspNetCore.Components.Web.d5yn0hdxrw.wasm",
        "hash": "sha256-X/8kxMED/S6KvTx6hoeBSEy4BdTtx83zgnrEVKgabFk=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 144464,
        "virtualPath": "Microsoft.AspNetCore.Components.WebAssembly.wasm",
        "name": "Microsoft.AspNetCore.Components.WebAssembly.e5tz3z9zwt.wasm",
        "hash": "sha256-Uh1ZZX+l5vlwpbshhCYpHcgIXdVlJiXNMtXA66w7JsQ=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 8784,
        "virtualPath": "Microsoft.Extensions.Configuration.wasm",
        "name": "Microsoft.Extensions.Configuration.v6sxplcg09.wasm",
        "hash": "sha256-9/kECwn/s7cHd1yJW4L8rjweUAVcB45OzZCW5VYoX4Q=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 12880,
        "virtualPath": "Microsoft.Extensions.Configuration.EnvironmentVariables.wasm",
        "name": "Microsoft.Extensions.Configuration.EnvironmentVariables.ew8ecez155.wasm",
        "hash": "sha256-cudWiSEbmLvo3c9bNuUpT6AjN5JCWEIMIejI4NRGqxo=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 9808,
        "virtualPath": "Microsoft.Extensions.Configuration.Json.wasm",
        "name": "Microsoft.Extensions.Configuration.Json.u56zulletv.wasm",
        "hash": "sha256-DtTpCbKCiSayaLW5JLt8HCZ69XJLww/QqxWk0uM6uJs=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 47696,
        "virtualPath": "Microsoft.Extensions.DependencyInjection.wasm",
        "name": "Microsoft.Extensions.DependencyInjection.loivebctpj.wasm",
        "hash": "sha256-q7WmRl6zRZ6StTjTV1hyyg3kxdLMCoFbsn4YEHo5yBI=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 17488,
        "virtualPath": "Microsoft.Extensions.Logging.wasm",
        "name": "Microsoft.Extensions.Logging.9h9fdmyl8l.wasm",
        "hash": "sha256-vYJpbeloKo59/FVC/gF4LLVr2OsbUEYbv8hvXXd82rU=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 47184,
        "virtualPath": "Microsoft.JSInterop.wasm",
        "name": "Microsoft.JSInterop.k2fwfd6ovx.wasm",
        "hash": "sha256-tMgKTf952SuHjzoKtWCXqb/mch8gan3snCA5sp5eYQ0=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 11856,
        "virtualPath": "Microsoft.JSInterop.WebAssembly.wasm",
        "name": "Microsoft.JSInterop.WebAssembly.tygea5avio.wasm",
        "hash": "sha256-ZSuy4bgZa4Z/euq+IAv1IOTVFjgz6B0qtUc/cp8hgAs=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 6736,
        "virtualPath": "Microsoft.Extensions.Configuration.Abstractions.wasm",
        "name": "Microsoft.Extensions.Configuration.Abstractions.1vlzdluzv9.wasm",
        "hash": "sha256-k2XgcjIawXPvd8t1AGRRyC4bbjn/041HKj0Xc/wU17c=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 25680,
        "virtualPath": "Microsoft.Extensions.DependencyInjection.Abstractions.wasm",
        "name": "Microsoft.Extensions.DependencyInjection.Abstractions.28wzym960d.wasm",
        "hash": "sha256-4hdcDrPfbQBXYM69DxNDkVWOlc9K7VnGdJcJPhQrkAE=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 5200,
        "virtualPath": "Microsoft.Extensions.Hosting.Abstractions.wasm",
        "name": "Microsoft.Extensions.Hosting.Abstractions.waut8jmbq8.wasm",
        "hash": "sha256-qJJuaGsDDwglXdxMie4uZJPps5cQ+SewJkLYN/3NVBU=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 28240,
        "virtualPath": "Microsoft.Extensions.Logging.Abstractions.wasm",
        "name": "Microsoft.Extensions.Logging.Abstractions.45mc6rqj7h.wasm",
        "hash": "sha256-6JLcQTj5RpTaYRLt0aDwb+QDNX+T4/gT+EkWFmGGPNA=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 16976,
        "virtualPath": "Microsoft.Extensions.Options.wasm",
        "name": "Microsoft.Extensions.Options.1r8s10qk0q.wasm",
        "hash": "sha256-s6N1I/NjQkbJcig6jb7FxLg42ZpXNUHEXKBPBVp1aFw=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 10832,
        "virtualPath": "Microsoft.Extensions.Primitives.wasm",
        "name": "Microsoft.Extensions.Primitives.aoy8w2b31c.wasm",
        "hash": "sha256-ijlRDIlEZppTfR6AQ1vDQ2llMuSO6rQPiROzjdc9iJc=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 5712,
        "virtualPath": "System.Collections.Concurrent.wasm",
        "name": "System.Collections.Concurrent.nx5ldm1xjr.wasm",
        "hash": "sha256-tVlF/cTK01nm3L9RJ56dsZ63rwEF6iTXBQTccxiqZhI=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 54352,
        "virtualPath": "System.Collections.Immutable.wasm",
        "name": "System.Collections.Immutable.32ci7xep1i.wasm",
        "hash": "sha256-dUewsUJfDkKJqp2XInw4trIcPE1tUMi6ZmttXd+oCG0=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 37456,
        "virtualPath": "System.Collections.wasm",
        "name": "System.Collections.2b0rw36cmz.wasm",
        "hash": "sha256-TqbuTyuANKtPphhwcNleG6eOEgzUXhBbMUuTsikUpLc=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 4688,
        "virtualPath": "System.ComponentModel.wasm",
        "name": "System.ComponentModel.292y6wvbzu.wasm",
        "hash": "sha256-5jVB8bTKcgRiuZtri0RAZLTLDgUi9so4jBRzEzn+brk=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 14416,
        "virtualPath": "System.Console.wasm",
        "name": "System.Console.jtz3534lns.wasm",
        "hash": "sha256-6Zb+4Od5Sv3sV0IFu4ljuQ7aIkwiUT/Uvby2XCqk/wg=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 7760,
        "virtualPath": "System.Diagnostics.DiagnosticSource.wasm",
        "name": "System.Diagnostics.DiagnosticSource.sjv3f2inil.wasm",
        "hash": "sha256-eFm1iBAzqBpLkVdy6c35S8mgg6AgmmQrP2FLGpgF8B4=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 5712,
        "virtualPath": "System.IO.Pipelines.wasm",
        "name": "System.IO.Pipelines.6h3nwgp6jb.wasm",
        "hash": "sha256-ph6kX8DqX7PT01xdyWmsUzrnwZFVnbSgZBYphRQbZrs=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 35408,
        "virtualPath": "System.Linq.wasm",
        "name": "System.Linq.15k0bjhzrs.wasm",
        "hash": "sha256-C7Pdxme+PfmKJTAGbMPmMjdnXqV1B9Vehce06UGY0Bc=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 14928,
        "virtualPath": "System.Memory.wasm",
        "name": "System.Memory.bxm95rdtbu.wasm",
        "hash": "sha256-saKVikqgdzT2ZT9DpVSA+WTu5fNcYNEdDCi/MEskRXU=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 19024,
        "virtualPath": "System.Net.Http.Json.wasm",
        "name": "System.Net.Http.Json.34zgcnwycf.wasm",
        "hash": "sha256-w90SyZ7wi892fQuN9ZutNvGX9AWYAW7iZb3pz8cy+wg=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 128592,
        "virtualPath": "System.Net.Http.wasm",
        "name": "System.Net.Http.etzj0p3lf8.wasm",
        "hash": "sha256-7k8A3g+S/sKo+dfWlS8IXsVE/t4fCewRc7+fTtanZ20=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 7248,
        "virtualPath": "System.Net.Primitives.wasm",
        "name": "System.Net.Primitives.o9zcpsx2i0.wasm",
        "hash": "sha256-jHYDlV8Pf6V8Yln6CJ6QyjsXbGbbeXTBXCkSwMtmzu8=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 64592,
        "virtualPath": "System.Private.Uri.wasm",
        "name": "System.Private.Uri.gid2qfk2zh.wasm",
        "hash": "sha256-GJlj8zW8Ob+6AGZv23ElAavHj8Lcx6rUDrXFMHtLABs=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 43600,
        "virtualPath": "System.Runtime.InteropServices.JavaScript.wasm",
        "name": "System.Runtime.InteropServices.JavaScript.382e3k7p7h.wasm",
        "hash": "sha256-w2XkxoiCIztA5DVpef/IIc5mJkMoazy9i42ZXcqGJv0=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 4688,
        "virtualPath": "System.Runtime.InteropServices.wasm",
        "name": "System.Runtime.InteropServices.h6gdq674hx.wasm",
        "hash": "sha256-18oUlXAqD1S0WSKza8H7f/n2zi5sdfRxF0aJ0jb+czo=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 8272,
        "virtualPath": "System.Runtime.wasm",
        "name": "System.Runtime.gzrbjlwy8v.wasm",
        "hash": "sha256-lLbmd7D+ZQKZT/nhCkWNUeUQTBQsH3nv+0j9GFyZblo=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 21584,
        "virtualPath": "System.Security.Cryptography.wasm",
        "name": "System.Security.Cryptography.q01vitazvv.wasm",
        "hash": "sha256-FqPTzDSV7A/539LCNmdNgSy6Kxdj/XzVgi20RMnm9vw=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 30288,
        "virtualPath": "System.Text.Encodings.Web.wasm",
        "name": "System.Text.Encodings.Web.d45ulinog3.wasm",
        "hash": "sha256-k100o/nsAHmpkc+XpzrWvDUdM4dlGpmH+3b+sWmrQpw=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 450128,
        "virtualPath": "System.Text.Json.wasm",
        "name": "System.Text.Json.bcwrgihkyy.wasm",
        "hash": "sha256-e4RknOD7P2wb4BvNf8RUPOsfX5iBLwfcvYY/3wwXTgw=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 15440,
        "virtualPath": "System.Text.RegularExpressions.wasm",
        "name": "System.Text.RegularExpressions.h36hhwbj08.wasm",
        "hash": "sha256-Hdoo9WI57J0U3kFuSy9kVFjn+uITyOg29yWpr6vZgVU=",
        "cache": "force-cache"
      },
      {
        "payloadSize": 521808,
        "virtualPath": "BenchViewer.wasm",
        "name": "BenchViewer.2nfmqm947d.wasm",
        "hash": "sha256-rvqfCAz1Qhx30J4U4RHA8+nvwxYshkSlETqP1NB7oIs=",
        "cache": "force-cache"
      }
    ]
  },
  "disableIntegrityCheck": true,
  "debugLevel": 0,
  "globalizationMode": "sharded",
  "extensions": {
    "blazor": {}
  },
  "runtimeConfig": {
    "runtimeOptions": {
      "configProperties": {
        "Microsoft.AspNetCore.Components.Routing.RegexConstraintSupport": false,
        "Microsoft.Extensions.DependencyInjection.VerifyOpenGenericServiceTrimmability": true,
        "System.ComponentModel.DefaultValueAttribute.IsSupported": false,
        "System.ComponentModel.Design.IDesignerHost.IsSupported": false,
        "System.ComponentModel.TypeConverter.EnableUnsafeBinaryFormatterInDesigntimeLicenseContextSerialization": false,
        "System.ComponentModel.TypeDescriptor.IsComObjectDescriptorSupported": false,
        "System.Data.DataSet.XmlSerializationIsSupported": false,
        "System.Diagnostics.Debugger.IsSupported": false,
        "System.GC.Server": true,
        "System.Globalization.Invariant": false,
        "System.TimeZoneInfo.Invariant": false,
        "System.Linq.Enumerable.IsSizeOptimized": true,
        "System.Net.Http.WasmEnableStreamingResponse": true,
        "System.Net.SocketsHttpHandler.Http3Support": false,
        "System.Reflection.Metadata.MetadataUpdater.IsSupported": false,
        "System.Resources.ResourceManager.AllowCustomResourceTypes": false,
        "System.Resources.UseSystemResourceKeys": true,
        "System.Runtime.CompilerServices.RuntimeFeature.IsDynamicCodeSupported": true,
        "System.Runtime.InteropServices.BuiltInComInterop.IsSupported": false,
        "System.Runtime.InteropServices.EnableConsumingManagedCodeFromNativeHosting": false,
        "System.Runtime.InteropServices.EnableCppCLIHostActivation": false,
        "System.Runtime.InteropServices.Marshalling.EnableGeneratedComInterfaceComImportInterop": false,
        "System.Runtime.Serialization.EnableUnsafeBinaryFormatterSerialization": false,
        "System.StartupHookProvider.IsSupported": false,
        "System.Text.Encoding.EnableUnsafeUTF7Encoding": false,
        "System.Text.Json.JsonSerializer.IsReflectionEnabledByDefault": true,
        "System.Threading.Thread.EnableAutoreleasePool": false,
        "Microsoft.AspNetCore.Components.Endpoints.NavigationManager.DisableThrowNavigationException": false,
        "System.Diagnostics.StackTrace.IsLineNumberSupported": false,
        "System.Linq.Expressions.Interpreter.IsPrecompiledCallSupported": false,
        "System.Runtime.CompilerServices.RuntimeFeature.IsMultithreadingSupported": false,
        "System.Diagnostics.Metrics.Meter.IsSupported": false,
        "System.Diagnostics.Tracing.EventSource.IsSupported": false,
        "System.Net.Http.EnableActivityPropagation": false
      }
    }
  }
}/*json-end*/);export{Rt as dotnet,U as exit};
//# sourceMappingURL=dotnet.js.map
