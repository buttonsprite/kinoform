import Foundation
import Speech
import AVFoundation

struct Word: Codable {
    let start: Double
    let end: Double
    let text: String
}
struct Transcript: Codable {
    let file: String
    let words: [Word]
}
@available(macOS 26, *)
func transcribe(_ url: URL, _ locale: Locale) async throws -> Transcript {
    let recognizer = SpeechTranscriber(locale:locale, transcriptionOptions:[], reportingOptions:[], attributeOptions:[.audioTimeRange])
    let analyzer = SpeechAnalyzer(modules:[recognizer])
    let reader = Task {
        var words: [Word] = []
        for try await result in recognizer.results {
            for run in result.text.runs {
                if let r = run.audioTimeRange {
                    words.append(Word(start:r.start.seconds, end:r.end.seconds, text:String(result.text[run.range].characters)))
                }
            }
        }
        return words
    }
    let file = try AVAudioFile(forReading:url)
    if let t = try await analyzer.analyzeSequence(from:file) {
        try await analyzer.finalizeAndFinish(through:t)
    } else { await analyzer.cancelAndFinishNow() }
    return Transcript(file:url.lastPathComponent, words:try await reader.value)
}
do {
    guard #available(macOS 26, *) else { throw NSError(domain:"Requires macOS 26",code:1) }
    let installed = await SpeechTranscriber.installedLocales
    guard let zh = installed.first(where:{$0.identifier.hasPrefix("zh") && ($0.identifier.contains("CN") || $0.identifier.contains("Hans"))}) else {
        throw NSError(domain:"Install on-device Chinese speech recognition first",code:2)
    }
    var batch:[Transcript] = []
    for input in CommandLine.arguments.dropFirst() {
        batch.append(try await transcribe(URL(fileURLWithPath:input),zh))
    }
    FileHandle.standardOutput.write(try JSONEncoder().encode(batch))
} catch {
    FileHandle.standardError.write(Data(String(describing:error).utf8))
    exit(1)
}
