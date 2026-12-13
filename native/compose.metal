#include <metal_stdlib>
using namespace metal;

// Compute the inverse mapping for a moving foreground over a decoded background.
// The timeline and both renderers receive the same poses from src/scene.ts.
kernel void compose(device const uchar4* bg [[buffer(0)]],
                    device uchar4* out [[buffer(1)]],
                    constant float* v [[buffer(2)]],
                    texture2d<float, access::sample> image [[texture(0)]],
                    uint2 id [[thread_position_in_grid]]) {
    float2 size=float2(v[0],v[1]);
    uint i=id.y*uint(size.x)+id.x;
    float2 d=float2(id)+.5f-size*float2(v[2],v[3]);
    float c=cos(v[5]),s=sin(v[5]);
    float2 local=float2(d.x*c+d.y*s,-d.x*s+d.y*c);
    float2 extent=size.x*v[4]*float2(1.f,float(image.get_height())/image.get_width());
    float2 uv=local/extent+.5f;
    float unit=min(extent.x,extent.y), r=v[7]*unit;
    float2 q=abs(local)-extent*.5f+r;
    float edge=length(max(q,0.f))+min(max(q.x,q.y),0.f)-r;
    if(edge>.5f || v[6]<=0.f) {out[i]=bg[i];return;}
    constexpr sampler linear(coord::normalized,address::clamp_to_edge,filter::linear);
    float4 fg=image.sample(linear,uv);
    if(v[8]==1.f){
        float t=dot(uv,extent*extent)/dot(extent,extent);
        float a=t<.48f?.333f*(1.f-t/.48f):.212f*(1.f-(t-.49f)/.51f);
        fg.rgb=mix(fg.rgb,float3(1.f),a);
    }
    if(v[8]==2.f && edge>-.045f*unit)fg=float4(1.f,.973f,.922f,1.f);
    float alpha=saturate(.5f-edge)*v[6]*fg.a;
    float3 rgb=mix(float3(bg[i].rgb)/255.f,fg.rgb,alpha);
    out[i]=uchar4(uchar3(255.f*saturate(rgb)+.5f),255);
}
