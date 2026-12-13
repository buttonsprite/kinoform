import Foundation
import Vision
import AVFoundation
import ImageIO

struct Box: Codable {
    let text: String
    let score: Float
    let x: Double
    let y: Double
    let w: Double
    let h: Double
}
struct Reading: Codable {
    let frame: Int
    let boxes: [Box]
    let faces: [Box]
}
func recognize(_ image: CGImage, frame:Int) throws -> Reading {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["zh-Hans","en-US"]
    request.usesLanguageCorrection = false
    request.minimumTextHeight = 0.008
    let detector = VNDetectFaceRectanglesRequest()
    try VNImageRequestHandler(cgImage:image, options:[:]).perform([request, detector])
    let faces = (detector.results ?? []).map { f in
        Box(text:"",score:f.confidence, x:f.boundingBox.midX, y:1-f.boundingBox.midY,
            w:f.boundingBox.width, h:f.boundingBox.height)
    }
    let boxes:[Box] = (request.results ?? []).compactMap { item in
        guard let best = item.topCandidates(1).first else { return nil }
        let box = item.boundingBox
        return Box(text:best.string,score:best.confidence,x:box.midX,y:1-box.midY,w:box.width,h:box.height)
    }
    return Reading(frame:frame,boxes:boxes,faces:faces)
}
do {
    let args=CommandLine.arguments
    if args.count>2 && args[1]=="--stills" {
        var rows:[Reading]=[]
        for i in stride(from:2,to:args.count-1,by:2) {
            let uri=URL(fileURLWithPath:args[i+1])
            guard let frame=Int(args[i]), let source=CGImageSourceCreateWithURL(uri as CFURL,nil),
                  let image=CGImageSourceCreateImageAtIndex(source,0,nil) else {
                throw NSError(domain:"Unable to decode still",code:2)
            }
            rows.append(try autoreleasepool {try recognize(image,frame:frame)})
        }
        FileHandle.standardOutput.write(try JSONEncoder().encode(rows))
        exit(0)
    }
    guard args.count==5, let start=Int(args[2]), let end=Int(args[3]), let step=Int(args[4]),
          start>=0, end>start, step>0, (end-start-1)/step<600 else {
        throw NSError(domain:"Expected media, first frame, end frame and sample step",code:1)
    }
    let url=URL(fileURLWithPath:args[1])
    var rows:[Reading]=[]
    if ["png","jpeg","jpg","webp"].contains(url.pathExtension.lowercased()),
       let src=CGImageSourceCreateWithURL(url as CFURL,nil),let img=CGImageSourceCreateImageAtIndex(src,0,nil){
        rows.append(try recognize(img,frame:0))
    } else {
        let generator = AVAssetImageGenerator(asset: AVURLAsset(url:url))
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width:1920,height:1920)
        generator.requestedTimeToleranceAfter = CMTime(value:1,timescale:24)
        generator.requestedTimeToleranceBefore = CMTime(value:1,timescale:24)
        for f in stride(from:start,to:end,by:step) {
            let (img,_) = try await generator.image(at:CMTime(value:CMTimeValue(f),timescale:24))
            let reading=try autoreleasepool {try recognize(img,frame:f)}
            rows.append(reading)
        }
    }
    FileHandle.standardOutput.write(try JSONEncoder().encode(rows))
} catch {
    FileHandle.standardError.write(Data(String(describing:error).utf8))
    exit(1)
}
