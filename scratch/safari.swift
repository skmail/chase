// The game in the engine of Safari, in a hidden window, as an iPhone sees it: prints errors with their place, and saves pictures.
//   swiftc -O scratch/safari.swift -o <scratchpad>/safari && <scratchpad>/safari http://localhost:5181/ 400 14 30
//   Arguments: address, most seconds for the load, seconds after the load for each picture.
import AppKit
import WebKit

let SCRIPT = """
const say = (kind, text) => window.webkit.messageHandlers.say.postMessage(kind + ': ' + text);
for (const kind of ['error', 'warn']) { const own = console[kind]; console[kind] = (...all) => { say(kind, all.map((one) => one && one.stack ? one.message + ' @ ' + one.stack : String(one)).join(' ')); own.apply(console, all); }; }
addEventListener('error', (e) => say('page error', e.message + ' ' + e.filename + ':' + e.lineno));
addEventListener('unhandledrejection', (e) => say('rejected', e.reason && e.reason.stack ? e.reason.message + ' @ ' + e.reason.stack : String(e.reason)));
if (!navigator.gpu) say('note', 'no WebGPU here');
if (window.GPUDevice) for (const name of ['createRenderPipelineAsync', 'createComputePipelineAsync']) { const real = GPUDevice.prototype[name];
  GPUDevice.prototype[name] = function (given) { return real.call(this, given).catch((error) => { say('pipeline', (given.label || '?') + ' [' + [given.vertex, given.fragment, given.compute].filter(Boolean).map((one) => one.module.label + '.' + one.entryPoint).join(' ') + ']: ' + error.message); throw error; }); }; }
if (window.GPUAdapter) { const real = Object.getOwnPropertyDescriptor(GPUAdapter.prototype, 'features').get;
  Object.defineProperty(GPUAdapter.prototype, 'features', { get() { return new Set([...real.call(this)].filter((name) => !name.startsWith('texture-compression-bc'))); } }); }
"""

final class Probe: NSObject, WKScriptMessageHandler {
  let args = CommandLine.arguments
  var web: WKWebView!
  var window: NSWindow!
  let begun = Date()
  func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { print(String(format: "%.0f s ", Date().timeIntervalSince(begun)) + String("\(m.body)".prefix(1500))); fflush(stdout) }
  func start() {
    let setup = WKWebViewConfiguration()
    setup.websiteDataStore = .nonPersistent()
    setup.userContentController.addUserScript(WKUserScript(source: SCRIPT, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    setup.userContentController.add(self, name: "say")
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: 390, height: 844), configuration: setup)
    // A window that nobody sees is slowed down, and then the load takes for ever.
    let brake = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
    if web.responds(to: brake) { typealias Set = @convention(c) (AnyObject, Selector, Bool) -> Void; unsafeBitCast(web.method(for: brake), to: Set.self)(web, brake, false) }
    // Far outside of the screen, so that it covers nothing.
    window = NSWindow(contentRect: NSRect(x: -3000, y: 0, width: 390, height: 844), styleMask: [.borderless], backing: .buffered, defer: false)
    window.contentView = web
    window.orderBack(nil)
    web.load(URLRequest(url: URL(string: args[1])!))
    look()
  }
  func look() {
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [self] in
      web.evaluateJavaScript("(() => { const l = document.querySelector('#loading'); return !l ? 'done' : l.dataset.failed ? 'failed ' + l.querySelector('p').textContent : l.querySelector('[role=progressbar]').getAttribute('aria-valuenow'); })()") { [self] value, _ in
        let state = "\(value ?? "?")"
        let past = Date().timeIntervalSince(begun)
        if state == "done" { print("loaded after \(Int(past)) s"); pictures(Array(args.dropFirst(3)), Date()); return }
        if state.hasPrefix("failed") || past > Double(args[2])! { print("\(Int(past)) s: \(state)"); DispatchQueue.main.asyncAfter(deadline: .now() + 25) { exit(1) }; return }
        look()
      }
    }
  }
  func pictures(_ left: [String], _ from: Date) {
    guard let next = left.first else { exit(0) }
    DispatchQueue.main.asyncAfter(deadline: .now() + max(Double(next)! - Date().timeIntervalSince(from), 0)) { [self] in
      web.takeSnapshot(with: nil) { [self] image, error in
        if let image, let tiff = image.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) { try? png.write(to: URL(fileURLWithPath: "scratch/shots/safari-\(next).png")) } else { print("no picture: \(String(describing: error))") }
        pictures(Array(left.dropFirst()), from)
      }
    }
  }
}
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .latencyCritical], reason: "probe")
setvbuf(stdout, nil, _IOLBF, 0)
let probe = Probe()
probe.start()
app.run()
