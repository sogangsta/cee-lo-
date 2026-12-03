set -x
apt-get update -qq && apt-get install -y -qq git curl ffmpeg libsndfile1 >/dev/null
pip install -q uv huggingface_hub soundfile
cd /opt && git clone -q https://github.com/sgl-project/sglang-omni.git && cd sglang-omni
uv pip install --system --prerelease=allow -e ".[fishaudio]" 2>&1 | tail -5
hf download fishaudio/drama-3 >/dev/null 2>&1
(sgl-omni serve --model-path fishaudio/drama-3 --port 8000 > /tmp/server.log 2>&1 &)
for i in $(seq 1 120); do curl -sf localhost:8000/health && break; sleep 10; done
tail -20 /tmp/server.log
curl -sL https://raw.githubusercontent.com/sogangsta/cee-lo-/e32b0f835aa01116fe090d090abcd717f97052fe/v2/jobs/drama3_audition.py -o /tmp/d3.py && python /tmp/d3.py
