---
title: "RTX 5070 Ti、M5 Pro 和 M1 Max 跑 Qwen4，哪台写代码更快？"
description: "用 Qwen4-35B-A3B 在 RTX 5070 Ti 16GB、M5 Pro 48GB 和 M1 Max 32GB 上实测 Java 编程，对比同一份 GGUF 的生成速度、长上下文首字等待和代码通过率，记录最后选用 Basalt、Splash 和 Ollama 的原因。"
date: 2026-12-26
badge: AI
tags:
  - "AI"
  - "Qwen4"
  - "Ollama"
  - "macOS"
  - "Java"
draft: false
archive: true
---

我手上有三台电脑。一台 Windows，装了张 16 GB 显存的 RTX 5070 Ti，另外两台是 48 GB 的 M5 Pro 和 32 GB 的 M1 Max。

想在本地跑个模型帮我写代码，平时该开哪台？我给三台电脑出了同一道 Java 题，底座都用 **Qwen4-35B-A3B**。跑得最快的是 5070 Ti。最让我意外的是，给 M5 Pro 换套推理方案，同一份模型的生成速度竟然能差到近 4 倍。

<!-- more -->

![三机横评插画，一张三风扇 RTX 5070 Ti 显卡和两台正在运行代码的 MacBook Pro](./qwen4-rtx-5070-ti-m5-pro-m1-max/three-machines.webp)

## 三台电脑，最后各留了什么？

我给模型看了 60 条模拟业务事件，让它用 Java 17 写一个滑动窗口限流器。下面是我最后留下的日常配置，速度单位是 token/s。

| 机器 | 引擎 | 量化 | 上下文窗口 | 生成速度 |
|---|---|---|---:|---:|
| RTX 5070 Ti 16 GB 显存 + 32 GB 内存 | Basalt | NVFP4 | 32K | **367.3** |
| M5 Pro 48 GB，16 核 GPU | Splash | UD-IQ4_XS | 32K | **187.9** |
| M1 Max 32 GB，32 核 GPU | Ollama MTP 2 | UD-IQ4_XS | 16K | **58.6** |

这里的 32K、16K 是给服务设置的窗口上限。三台机器实际读到的题目一样长，都是 1,497 个 token。Windows 和 Mac 用的量化不同，这张表回答的是把三台机器各自调好以后，我能用上什么速度。

12 月 25 日这轮实测，我在每台机器上直接调用本机的流式接口。先预热，温度设为 0，一次只发一个请求。测速时关掉思考，固定生成 256 个 token，取引擎报告的三轮生成速度中位数。首字等待单独计时。代码写到一半也会截断，所以我另外出了一组完整题，让模型写完，再把答案交给 Java 编译器和测试程序。文里的耗时都算到模型回答结束，编译和跑测试的时间另计。

## 都用同一个引擎，差距还有多大？

我在三台机器上都跑过 PolyStrata，用的是完全相同的两片 GGUF，上下文窗口都设为 4K。还是那 60 条事件，输入、输出长度也一样。[模型分片](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/tree/3260a77d6f04ad2a5b227b1915b6a1d148140fad/UD-IQ4_XS) · [PolyStrata](https://github.com/simplexai-labs/PolyStrata)

| 机器 | 首测（token/s） | 复测（token/s） | 复测时的变化 |
|---|---:|---:|---|
| RTX 5070 Ti | 88.9 | 136.7 | 重启引擎，首测时有后台下载 |
| M5 Pro | 50.9 | 86.7 | MTP 窗口调到 8 |
| M1 Max | 34.6 | 55.2 | MTP 窗口调到 4 |

两片文件加起来约 32.04 GB，16 GB 的显卡怎么跑起来的？这份模型有一部分查找表可以按需读取，引擎也可以把部分权重放在系统内存里。Windows 上的 32 GB 内存能帮忙装下模型，GPU 访问这部分数据的代价却和访问显存不同。

两台 Mac 复测时，内存里也能常驻更多的专家权重。再加上后台负载的变化，很难从两轮成绩里单独算出调一个参数能快多少。倒是有一点挺明确，**只跑完第一轮就收工，我会低估手上每一台机器。**

## 5070 Ti 上，九份代码能直接用几份？

Windows 上我还试了 KVMem。同样是 4K 窗口和这份 GGUF，给显存预留 1,280 MiB 的那轮跑到了 160.7 token/s。最后我把日常窗口开到 32K，重点对比了两套各自带量化方案的引擎，Basalt 0.11.0 用 NVFP4，qwen4_fast 0.4.1 用 IQ3_XXS，两边的 KV 缓存都用 INT8。[Basalt](https://basaltllm.com/engine/#start) · [qwen4_fast](https://github.com/chenwainuo/qwen4_fast) · [KVMem](https://github.com/kvmem/kvmem)

| 实际输入（token） | Basalt 首字 | qwen4_fast 首字 | Basalt 生成（token/s） | qwen4_fast 生成（token/s） |
|---:|---:|---:|---:|---:|
| 76 | 0.124 秒 | 0.099 秒 | 428.6 | 292.4 |
| 1,497 | 0.192 秒 | 0.327 秒 | 367.3 | 289.7 |
| 16,378 | 0.894 秒 | 3.460 秒 | 409.6 | 283.2 |
| 32,478 | 1.774 秒 | 6.953 秒 | 418.0 | 297.0 |

只发一句短需求，qwen4_fast 先出字。把窗口快塞满时，Basalt 用 **2.34 秒**就把 256 个 token 全部吐完了，qwen4_fast 要等到第 **6.95 秒**才开始出字。

接下来我把思考强度调到 High，要求直接返回 Java 源码。每道题跑三次，原样保存回答，编译成功、所有测试通过才算过。

| 完整题 | Basalt 原样通过 | qwen4_fast 原样通过 |
|---|---:|---:|
| 按用户限流，单次可消耗多个额度 | 3/3 | 0/3 |
| 支持 TTL 过期和 LRU 淘汰的缓存 | 3/3 | 0/3 |
| 把业务规则分散在近 3 万个 token 里 | 3/3 | 2/3 |

看到 9/9 和 2/9，我去翻了那七份失败的答案。四份在源码外面包了 Markdown 代码围栏，三份把 `import` 写到了类定义后面。**去掉围栏、挪好导入语句，七份全过了。**

![RTX 5070 Ti 上两套方案各生成九份 Java 代码，Basalt 九份原样通过，qwen4_fast 两份原样通过、四份需去掉代码围栏、三份需调整导入位置](./qwen4-rtx-5070-ti-m5-pro-m1-max/java-checks.webp)

自己复制代码时，我顺手就能改掉。换成 Agent 把回答直接写进 `.java` 文件，这一步就得靠工具处理，或者再跑一轮编译、把报错发回去。加上读长输入时的差距，5070 Ti 上我留下了 Basalt。

这九次只有三道题，缓存题也只测了单线程语义。关掉思考再做限流器，结果刚好反过来，Basalt 三次都没过，qwen4_fast 三次全过。

## M5 Pro 上，同一份模型从 51 跑到了 194 token/s

这台 Mac 最值得折腾的是推理引擎。我把窗口固定在 4K，复用同一份 GGUF。最后一列从发出请求算到收完 256 个 token，包含等第一个字的时间。

| 推理配置 | 生成速度（token/s） | 总耗时 |
|---|---:|---:|
| Ollama 默认 | 51.3 | 6.60 秒 |
| Ollama MTP 2 + Q8 KV | 80.0 | 4.72 秒 |
| llama.cpp MTP 2 | 81.0 | 4.61 秒 |
| PolyStrata MTP 8 | 86.7 | 4.07 秒 |
| Splash + DFlash2 | **194.5** | **1.82 秒** |

MTP 和 DFlash2 都能让模型先试着往后多写几个 token，再一起验证。猜得准，一轮就能留下好几个。表里 MTP 后面的数字表示草稿上限或验证窗口，具体含义随引擎而变。默认 Ollama 已经用上了 GPU，调优那组同时开了 Flash Attention，换了 Q8 缓存。Ollama 命中了 13 个公共前缀 token，Splash 是 0。[Splash 1.9.1](https://github.com/incoai/splash/releases/tag/1.9.1) · [DFlash2 草稿模型](https://huggingface.co/RadixArk/Qwen4-35B-A3B-Dflash2)

我还给 Splash 换过一份 MLX 4bit 权重。同一道测速题，它跑到了 **219.0 token/s**。照这个成绩，我应该留 MLX 才对。[MLX 4bit 权重](https://huggingface.co/mlx-community/Qwen4-35B-A3B-4bit-text)

可到了 32K 窗口下写完整的 TTL 缓存，MLX 用完 3,072 个生成 token，连代码都没给我。把上限加到 6,144，重试用了 14.23 秒。GGUF 只用了 8.48 秒。两份答案去掉代码围栏后，都通过了 420 项检查。我就继续用了手头这份 GGUF，日常开 32K，测速题还能跑到 **187.9 token/s**。

### 32K 接上 Agent，够用吗？

读几个文件，再带上历史对话、工具返回和编译日志，32K 很容易用完。我在 M5 Pro 上用合成事件记录把窗口填到接近上限，每组跑三轮，都没命中输入缓存。

输入从 32,072 个 token 加到 65,215 个，生成速度从 178.6 降到 169.9 token/s。可我盯着屏幕等回答的时间却翻了一倍多。

![M5 Pro 上收完 256 个 token，32K 这组首字等待 11.56 秒、总计 12.99 秒，64K 这组首字等待 26.64 秒、总计 28.09 秒](./qwen4-rtx-5070-ti-m5-pro-m1-max/context-time.webp)

64K 那组，等了将近 27 秒，真正看着它往外写只花了 1.45 秒。从 32K 到 64K，多等的 15 秒几乎全花在了读输入上。

我又把三条业务规则分别放到输入的开头、中间和结尾，让模型开 High 写完整实现。约 2.85 万和 6.24 万个 token 的两道题各跑一次，分别用了 17.29 秒和 34.76 秒，都通过了测试。这也是我平时用 32K、确实要读大段源码时才切 64K 的原因。

## M1 Max 上，我又用回了 Ollama

M5 Pro 上用的 Splash 1.9.1 要求 M3 或更新的芯片。我在 M1 Max 上把窗口开到 16K，拿 Ollama、Mote 和 llama.cpp 测了两种问法。第一种直接让模型写限流器，第二种在同一道题前面贴上 JDK 17 里完整的 `ArrayDeque` 源码，输入一下子从约 133 个 token 涨到了 11,125 个。[Ollama](https://github.com/ollama/ollama) · [Mote](https://github.com/ddalcu/mote) · [llama.cpp](https://github.com/ggml-org/llama.cpp)

两种问法都开启 High，各跑三次。三套方案的短题都过了，llama.cpp MTP 3 用时最短，中位数是 16.84 秒。带上源码，它还是最快，44.96 秒就交卷了。可它连续三次把 `long` 类型的时间戳写进 `int[]`，编译器直接报错。

Ollama 和 Mote 的答案每次都原样通过了测试。把这两套方案的完成时间中位数放在一起看，贴上源码前后，快慢顺序刚好反过来。

![M1 Max 上直接写限流器，Ollama 用时 17.71 秒，Mote 用时 27.58 秒。附上 ArrayDeque 源码后，两者分别用时 50.20 秒和 46.97 秒](./qwen4-rtx-5070-ti-m5-pro-m1-max/m1-workloads.webp)

带源码时，Mote 比 Ollama 早交卷 3 秒多，换回短题却要多等近 10 秒，加载时还出现过一次严重内存压力。

这台机器我打算放在后台跑，最后选了 Ollama 0.40.26，开 MTP 2。复测时我会看日志里实际接受了多少草稿 token，确认加速生效。当时启动服务用的环境变量是这几个。

```bash
export LLAMA_ARG_SPEC_TYPE=draft-mtp
export LLAMA_ARG_SPEC_DRAFT_N_MAX=2
export OLLAMA_FLASH_ATTENTION=1
export OLLAMA_KV_CACHE_TYPE=q8_0
```

## 最容易漏掉的错误，编译器也看不出来

最后贴一段 M5 Pro 上用 PolyStrata 关掉思考后写出来的限流器。规则很简单，同一个用户 60 秒内最多用 10 个额度，一次请求可以用掉好几个。

```java
int total = count;
for (long ts : events) {
    total++;
}

if (total > LIMIT) {
    return false;
}

events.addLast(second);
```

假设我刚用了 7 个额度，现在又要 4 个。你我都知道 7 加 4 超过了 10，可这段代码会放行。

问题出在最后一行。队列里只存了时间戳。下一次请求进来，循环每看到一条记录就加 1，前面用掉的 7 个额度只剩下了 1 个。程序算的是 **1 + 4**。

这份代码顺利通过了编译，14 个边界检查只过了 10 个，1,000 次随机请求里有 684 次和参考实现一致。我没把失败原因告诉模型，只把思考强度调到 High，重新发了一遍题目。这回它把时间戳和额度一起存了下来，14 个边界检查和 1,000 次随机请求全过。

现在要带着一大段源码问问题，我会先用 5070 Ti。显卡在忙别的，直接在 M5 Pro 上开 Splash 也很顺手。至于那台 M1 Max，放在后台慢慢跑，我还能腾出主力机的内存继续干活。

下次再换模型，我会把「先用 7 个额度，再申请 4 个」这两次请求留在测试里。光看终端里代码刷得有多快，真看不出它算的是几加几。
