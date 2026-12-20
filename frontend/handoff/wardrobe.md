> Historical design notes. See [the deployment handout](member-3.md) for the current cloud features and checks.

# Winter wardrobe · Member 2 and Member 3 handoff

This proposal does not change a shared contract. No remote scanner is configured and no model is shipped.

## Current implementation

The signed-in browser uses the existing POST /api/advisories with an empty object and the saved city. The local rule service consumes a subset of that response. Current readings can include wind and humidity. Forecast hours currently include temperature and sometimes apparent temperature. Never reuse current wind or humidity for a future hour. Morning is 06:00–12:00, afternoon 12:00–17:00 and evening 17:00–22:00 IST, each excluding its end. Presets find the next available reading across dates. Custom links require an exact timestamp.

The defaults below 12 °C and 20 °C, 15 km/h wind and 75% humidity are adjustable clothing preferences without medical significance. Temperatures in the next three hours help suggest removable layers. The service does not classify cardiovascular risk. Existing advisories remain authoritative.

## Member 2 · Optional future clothing service

Use ClothingRecommendationRequest and ClothingRecommendationResponse from src/wardrobe/types.ts as the frontend mapping target. Resolve the authenticated profile city and environmental warnings server-side. Do not accept client-supplied warnings as authoritative. Proposed input to the existing analysis workflow follows.

```json
{"at":"2026-12-20T09:00:00+05:30","extraWarmth":true}
```

Omit at for current observations. Validate against available hours. Return conditions with resolved city, timestamp, forecast flag, freshness, nullable temperatureC, feelsLike, wind in km/h, humidity percent, laterC, preference and warning intervals. Return reasons and layers, each with group, garment, alternatives, name, reason and optional. Use empty layers with a reason for stale or unavailable temperatures. Agree on transport before enabling.

## Member 3 · Optional vision integration

Keep the manual checklist independent of the provider. RecognitionTransport in src/wardrobe/recognition.ts is only a dependency injection boundary. No URL or permanent credentials are defined. Replace the demo copy and controls before wiring a live provider.

1. Authenticate a one-time request. Before any transmission show destination, purpose, retention, cancellation and an explicit per-photo confirmation. Declining keeps local selection available. Remove metadata and downsize locally. Revalidate size, pixel limits, content type and decoded data server-side. Agree on a transport cap that fits the gateway and Lambda payload limits after encoding. The 10 MB preview allowance is local only.
2. Proposed input is multipart/form-data with one binary image part named image and a consent version field. Never send a health profile, account email, location or raw checklist. Restrict origins, rate limit and use a least-privilege Lambda execution role for an approved Bedrock vision model. Disable payload logging and persistent image storage. Review provider processing terms before deployment.
3. Validate the model response against the allowed garment vocabulary and map unsupported labels to Unknown. Require visible garments only. Never infer identity, age, body attributes, temperature, medical conditions, fabric, warmth or hidden layers. Do not report a confidence value unless the provider actually supplies it. Proposed response follows.

```json
{"source":"model","detections":[{"garment":"Jacket"},{"garment":"Unknown","uncertain":true}]}
```

Use an empty detections array for no findings. If available, confidence is a model score in [0,1]. The provisional review cutoff of 0.70 needs validation. Always require explicit human confirmation. Handle unauthorized sessions, invalid type or size, rate limits, timeouts and unavailable services with manual fallback. Propagate cancellation. No endpoint, credentials or infrastructure are provisioned.

## Model evaluation

[Xenova SegFormer B2 Clothes](https://huggingface.co/Xenova/segformer_b2_clothes) offers Transformers.js browser inference. The [ONNX files](https://huggingface.co/Xenova/segformer_b2_clothes/tree/main/onnx) include a 28.8 MB quantized model and 110 MB full model before runtime costs. Its [label map](https://huggingface.co/Xenova/segformer_b2_clothes/blob/main/config.json) covers hats, pants, shoes, scarf and broad upper clothing. It cannot distinguish the needed upper layers. The [upstream model](https://huggingface.co/mattmdjaga/segformer_b2_clothes) lists a nonstandard license. Review the [SegFormer research and evaluation restrictions](https://github.com/NVlabs/SegFormer/blob/master/LICENSE) and weight rights before distribution. Browser execution could keep pixels local with self-hosted assets. No mobile latency or accuracy claims are supported. Before enabling inference, verify licensing, benchmark cold load, memory and median and p95 inference on representative Android and iOS devices, and measure per-category errors and rejection rates on consented samples.

Current demo results are deterministic and independent of the image. Open camera requests video only through getUserMedia on HTTPS or a secure loopback origin. Use this photo passes a local JPEG to the existing upload validator. Manual selection and file upload remain available if permission is denied. The Python preview binds to loopback. For phones, use a trusted HTTPS deployment with the integrated API and allow camera access for the site.
