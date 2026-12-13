#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#include <cstdio>
#include <vector>

static int fail(NSString *error) {
    fprintf(stderr,"%s\n",error.UTF8String);
    return 1;
}
int main(int argc,char** argv) {
 @autoreleasepool {
    if(argc!=4)return fail(@"Expected shader, compiled motion and image");
    id<MTLDevice> gpu=MTLCreateSystemDefaultDevice();
    if(!gpu)return fail(@"Metal unavailable");
    NSError *error=nil;
    NSString *code=[NSString stringWithContentsOfFile:@(argv[1]) encoding:NSUTF8StringEncoding error:&error];
    if(!code)return fail(error.localizedDescription);
    auto library=[gpu newLibraryWithSource:code options:nil error:&error];
    if(!library)return fail(error.localizedDescription);
    auto pipe=[gpu newComputePipelineStateWithFunction:[library newFunctionWithName:@"compose"] error:&error];
    if(!pipe)return fail(error.localizedDescription);
    auto queue=[gpu newCommandQueue];
    NSData *input=[NSData dataWithContentsOfFile:@(argv[2])];
    NSData *pixels=[NSData dataWithContentsOfFile:@(argv[3])];
    if(!input||!pixels)return fail(@"Missing inputs");
    NSDictionary *data=[NSJSONSerialization JSONObjectWithData:input options:0 error:&error];
    if(!data)return fail(error.localizedDescription);
    int w=[data[@"width"] intValue],h=[data[@"height"] intValue];
    int iw=[data[@"iw"] intValue],ih=[data[@"ih"] intValue];
    if(w<1||h<1||iw<1||ih<1||w>8192||h>8192||iw>8192||ih>8192||
       pixels.length!=size_t(iw)*ih*4)return fail(@"Unsupported dimensions");
    auto desc=[MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
        width:iw height:ih mipmapped:NO];
    desc.usage=MTLTextureUsageShaderRead;
    auto tex=[gpu newTextureWithDescriptor:desc];
    if(!tex)return fail(@"Cannot allocate texture");
    [tex replaceRegion:MTLRegionMake2D(0,0,iw,ih) mipmapLevel:0 withBytes:pixels.bytes bytesPerRow:iw*4];
    const size_t bytes=w*h*4;
    auto bg=[gpu newBufferWithLength:bytes options:MTLResourceStorageModeShared];
    auto out=[gpu newBufferWithLength:bytes options:MTLResourceStorageModeShared];
    if(!bg||!out||!queue)return fail(@"Cannot allocate buffers");
    NSArray *frames=data[@"frames"];
    for(NSArray *pose in frames) @autoreleasepool {
        if(pose.count!=7 || fread(bg.contents,1,bytes,stdin)!=bytes)return fail(@"Incomplete input frame");
        float v[9]={float(w),float(h)};
        for(int i=0;i<7;i++)v[i+2]=[pose[i] floatValue];
        auto cb=[queue commandBuffer];
        auto enc=[cb computeCommandEncoder];
        [enc setComputePipelineState:pipe];
        [enc setBuffer:bg offset:0 atIndex:0];
        [enc setBuffer:out offset:0 atIndex:1];
        [enc setBytes:v length:sizeof(v) atIndex:2];
        [enc setTexture:tex atIndex:0];
        [enc dispatchThreads:MTLSizeMake(w,h,1) threadsPerThreadgroup:MTLSizeMake(16,16,1)];
        [enc endEncoding];
        [cb commit];[cb waitUntilCompleted];
        if(!cb||cb.error)return fail(cb.error.localizedDescription ?: @"GPU command failed");
        if(fwrite(out.contents,1,bytes,stdout)!=bytes)return fail(@"Cannot write frame");
    }
    return 0;
 }
}
