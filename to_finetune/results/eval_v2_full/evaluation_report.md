# Master Benchmark Report: Legal Models Comparison

- **Evaluated on:** 603 questions from `data/v2/test.jsonl` (mode: test; sha256 `18b25a4ec453929b...`; skipped first 0 rows)
- **Sources:** {'grounded': 200, 'gsms': 105, 'v3': 298}
- **Train overlap:** 0 prompts overlapping the train set removed (normalised match vs `data/v2/train.jsonl`)
- **Decoding:** greedy (do_sample=False) | max new tokens: 768 | quant: none
- **BLEU** is corpus-level; **citation metrics** average only over items whose gold answer has citations.
- **Execution Node:** cn03 | Generated at: 2026-12-15 23:43:42

## Table 1: Model Accuracy & Legal Specialization Metrics

| Model | Deployment | Perplexity (PPL) ↓ | Eval Loss ↓ | ROUGE-2 (Bigram) ↑ | BLEU-4 ↑ | Citation Recall ↑ | Citation F1 ↑ | Legal Terminology ↑ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Qwen3-VL-4B (Base)** | HPC GPU (bf16) | **4.1** | 1.4108 | **15.86%** | **10.43** | **69.62%** | 56.03% | 1.71% |
| **Qwen3-VL-8B (Base)** | HPC GPU (bf16) | **3.9** | 1.3612 | **15.6%** | **10.13** | **70.12%** | 57.33% | 1.68% |
| **Qwen3-VL-4B old data (1ep)** | HPC GPU (bf16) | **2.34** | 0.8518 | **21.66%** | **18.41** | **60.43%** | 60.68% | 0.95% |
| **Qwen3-VL-4B old data (2ep)** | HPC GPU (bf16) | **2.3** | 0.832 | **23.85%** | **20.13** | **61.25%** | 61.17% | 1.06% |
| **Qwen3-VL-4B old data (4ep)** | HPC GPU (bf16) | **2.39** | 0.8696 | **19.83%** | **16.0** | **60.21%** | 59.17% | 0.98% |
| **Qwen3-VL-8B old data (2ep)** | HPC GPU (bf16) | **2.21** | 0.7927 | **22.65%** | **18.31** | **64.29%** | 64.56% | 0.95% |
| **Qwen3-VL-4B v2 (1ep, lr 1e-4, r32)** | HPC GPU (bf16) | **2.02** | 0.7028 | **48.55%** | **35.78** | **79.67%** | 80.83% | 0.8% |
| **Qwen3-VL-4B v2 (1ep, lr 5e-5, r32)** | HPC GPU (bf16) | **2.04** | 0.7113 | **48.07%** | **35.5** | **78.52%** | 79.71% | 0.71% |
| **Qwen3-VL-4B v2 (1ep, lr 1e-4, r64)** | HPC GPU (bf16) | **2.01** | 0.7003 | **48.29%** | **35.88** | **78.1%** | 79.02% | 0.84% |
| **Qwen3-VL-8B v2 (1ep, lr 1e-4, r32)** | HPC GPU (bf16) | **1.96** | 0.6716 | **48.76%** | **35.86** | **78.76%** | 79.48% | 0.74% |
| **Qwen3-VL-4B v2 (2ep, lr 1e-4, r32)** | HPC GPU (bf16) | **2.0** | 0.6917 | **49.25%** | **36.67** | **78.43%** | 79.0% | 0.8% |
| **Qwen3-VL-8B v2 (1ep, lr 2e-4, r32)** | HPC GPU (bf16) | **1.96** | 0.6721 | **49.27%** | **35.86** | **78.93%** | 79.37% | 0.75% |
| **Qwen3-VL-8B v2 (2ep, lr 1e-4, r32)** | HPC GPU (bf16) | **1.94** | 0.6612 | **49.61%** | **36.72** | **78.88%** | 79.96% | 0.76% |
| **Qwen3-VL-4B v2 (1ep, lr 2e-4, r32)** | HPC GPU (bf16) | **2.03** | 0.7061 | **48.2%** | **35.91** | **77.82%** | 78.53% | 0.77% |


## Table 2: Lexical Overlap, Latency & VRAM Efficiency

| Model | Deployment | ROUGE-1 ↑ | ROUGE-L ↑ | BLEU-1 ↑ | BLEU-2 ↑ | Throughput (tok/s) ↑ | Latency (s) ↓ | Peak GPU VRAM |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Qwen3-VL-4B (Base)** | HPC GPU (bf16) | 33.43% | 21.16% | 27.89 | 18.47 | 121.0 tok/s | 5.62s | **13.07 GB** |
| **Qwen3-VL-8B (Base)** | HPC GPU (bf16) | 34.58% | 20.91% | 29.63 | 19.28 | 162.3 tok/s | 3.96s | **21.15 GB** |
| **Qwen3-VL-4B old data (1ep)** | HPC GPU (bf16) | 41.51% | 27.32% | 41.61 | 29.57 | 88.5 tok/s | 5.56s | **13.32 GB** |
| **Qwen3-VL-4B old data (2ep)** | HPC GPU (bf16) | 43.29% | 28.83% | 42.93 | 31.19 | 84.3 tok/s | 6.01s | **13.32 GB** |
| **Qwen3-VL-4B old data (4ep)** | HPC GPU (bf16) | 38.66% | 25.59% | 36.72 | 25.98 | 84.4 tok/s | 6.73s | **13.32 GB** |
| **Qwen3-VL-8B old data (2ep)** | HPC GPU (bf16) | 41.34% | 27.34% | 39.07 | 28.44 | 105.3 tok/s | 5.33s | **21.51 GB** |
| **Qwen3-VL-4B v2 (1ep, lr 1e-4, r32)** | HPC GPU (bf16) | 65.47% | 54.5% | 57.04 | 46.2 | 69.1 tok/s | 5.09s | **13.32 GB** |
| **Qwen3-VL-4B v2 (1ep, lr 5e-5, r32)** | HPC GPU (bf16) | 64.55% | 53.96% | 56.4 | 45.75 | 66.5 tok/s | 5.34s | **13.32 GB** |
| **Qwen3-VL-4B v2 (1ep, lr 1e-4, r64)** | HPC GPU (bf16) | 65.12% | 54.19% | 57.47 | 46.47 | 108.0 tok/s | 3.31s | **13.57 GB** |
| **Qwen3-VL-8B v2 (1ep, lr 1e-4, r32)** | HPC GPU (bf16) | 65.34% | 54.47% | 56.98 | 46.28 | 82.5 tok/s | 4.25s | **21.51 GB** |
| **Qwen3-VL-4B v2 (2ep, lr 1e-4, r32)** | HPC GPU (bf16) | 66.38% | 54.71% | 58.5 | 47.41 | 68.3 tok/s | 5.21s | **13.32 GB** |
| **Qwen3-VL-8B v2 (1ep, lr 2e-4, r32)** | HPC GPU (bf16) | 65.96% | 54.92% | 56.95 | 46.25 | 81.8 tok/s | 4.23s | **21.51 GB** |
| **Qwen3-VL-8B v2 (2ep, lr 1e-4, r32)** | HPC GPU (bf16) | 66.66% | 55.02% | 58.56 | 47.5 | 82.6 tok/s | 4.23s | **21.51 GB** |
| **Qwen3-VL-4B v2 (1ep, lr 2e-4, r32)** | HPC GPU (bf16) | 65.14% | 54.08% | 57.21 | 46.35 | 68.4 tok/s | 5.15s | **13.32 GB** |


## Table 3: Run Integrity

| Model | Samples | Scored | Failed (API) | Loss OK / Failed | Hit token cap | Citation-applicable | Tokens estimated |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Qwen3-VL-4B (Base)** | 603 | 603 | 0 | 603 / 0 | 52.2% | 530 | no |
| **Qwen3-VL-8B (Base)** | 603 | 603 | 0 | 603 / 0 | 40.3% | 530 | no |
| **Qwen3-VL-4B old data (1ep)** | 603 | 603 | 0 | 603 / 0 | 15.3% | 530 | no |
| **Qwen3-VL-4B old data (2ep)** | 603 | 603 | 0 | 603 / 0 | 17.7% | 530 | no |
| **Qwen3-VL-4B old data (4ep)** | 603 | 603 | 0 | 603 / 0 | 37.3% | 530 | no |
| **Qwen3-VL-8B old data (2ep)** | 603 | 603 | 0 | 603 / 0 | 38.5% | 530 | no |
| **Qwen3-VL-4B v2 (1ep, lr 1e-4, r32)** | 603 | 603 | 0 | 603 / 0 | 16.3% | 530 | no |
| **Qwen3-VL-4B v2 (1ep, lr 5e-5, r32)** | 603 | 603 | 0 | 603 / 0 | 18.9% | 530 | no |
| **Qwen3-VL-4B v2 (1ep, lr 1e-4, r64)** | 603 | 603 | 0 | 603 / 0 | 19.4% | 530 | no |
| **Qwen3-VL-8B v2 (1ep, lr 1e-4, r32)** | 603 | 603 | 0 | 603 / 0 | 18.4% | 530 | no |
| **Qwen3-VL-4B v2 (2ep, lr 1e-4, r32)** | 603 | 603 | 0 | 603 / 0 | 16.1% | 530 | no |
| **Qwen3-VL-8B v2 (1ep, lr 2e-4, r32)** | 603 | 603 | 0 | 603 / 0 | 19.1% | 530 | no |
| **Qwen3-VL-8B v2 (2ep, lr 1e-4, r32)** | 603 | 603 | 0 | 603 / 0 | 16.9% | 530 | no |
| **Qwen3-VL-4B v2 (1ep, lr 2e-4, r32)** | 603 | 603 | 0 | 603 / 0 | 18.4% | 530 | no |


## Resolved Models (this run)

- **Qwen3-VL-4B (Base)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-4B-Instruct`, adapter `None`
- **Qwen3-VL-8B (Base)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-8B-Instruct`, adapter `None`
- **Qwen3-VL-4B old data (1ep)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-4B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-1ep/final_adapter`
- **Qwen3-VL-4B old data (2ep)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-4B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b/final_adapter`
- **Qwen3-VL-4B old data (4ep)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-4B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-4ep/final_adapter`
- **Qwen3-VL-8B old data (2ep)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-8B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-8b/final_adapter`
- **Qwen3-VL-4B v2 (1ep, lr 1e-4, r32)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-4B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-v2/final_adapter`
- **Qwen3-VL-4B v2 (1ep, lr 5e-5, r32)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-4B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-v2-lr5e-5/final_adapter`
- **Qwen3-VL-4B v2 (1ep, lr 1e-4, r64)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-4B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-v2-r64/final_adapter`
- **Qwen3-VL-8B v2 (1ep, lr 1e-4, r32)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-8B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-8b-v2/final_adapter`
- **Qwen3-VL-4B v2 (2ep, lr 1e-4, r32)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-4B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-v2-e2/final_adapter`
- **Qwen3-VL-8B v2 (1ep, lr 2e-4, r32)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-8B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-8b-v2-lr2e-4/final_adapter`
- **Qwen3-VL-8B v2 (2ep, lr 1e-4, r32)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-8B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-8b-v2-e2/final_adapter`
- **Qwen3-VL-4B v2 (1ep, lr 2e-4, r32)**: base `/scratch/ishan.jawale.pg26/models/Qwen3-VL-4B-Instruct`, adapter `/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-v2-lr2e-4/final_adapter`


## Side-by-Side Qualitative Sample Comparisons

### Test Sample 1:
**User Query:**
> You are an expert Indian Legal Assistant. Your task is to answer the user's question accurately using ONLY the provided evidence from Indian Acts, Statutes, and Supreme Court or High Court precedents.

IMPORTANT RULES & FORMATTING:
1. Do not invent l

**Gold Reference:**
> ### Summary
Section 114 of the BNS covers hurt. The evidence supplies the text of the section, reproduced below.

### Key Provisions
According to Evidence 3:
- Whoever causes bodily pain, disease or infirmity to any person is said to cause hurt.

### Note on the evidence
Evidence 1 is Section 114 of

**Qwen3-VL-4B (Base) Output:**
> ### Summary

Section 114 of the Bharatiya Nyaya Sanhita, 2023, defines the legal term **“hurt”**. It establishes that **any person who causes bodily pain, disease, or infirmity to another is said to have caused hurt**. This is a foundational definition used in subsequent sections, particularly Secti

**Qwen3-VL-8B (Base) Output:**
> ### Summary

Section 114 of the Bharatiya Nyaya Sanhita, 2023, does not exist in the retrieved legal evidence. The only reference to “Section 114” in the provided materials pertains to the **Indian Penal Code, 1860**, which defines the liability of an abettor who is present at the time of the offenc

**Qwen3-VL-4B old data (1ep) Output:**
> ### Summary
Section 114 of the Bharatiya Nyaya Sanhita, 2023, deals with the concept of "hurt" and its legal implications. It defines hurt as the causing of bodily pain, disease, or infirmity to any person. The section also outlines the punishment for causing grievous hurt, which includes imprisonme

**Qwen3-VL-4B old data (2ep) Output:**
> ### Summary of Section 114 of the Bharatiya Nyaya Sanhita, 2023

Section 114 of the Bharatiya Nyaya Sanhita, 2023, deals with the concept of "Hurt" and its legal implications. The section defines hurt as the act of causing bodily pain, disease, or infirmity to any person. This definition is crucial 

**Qwen3-VL-4B old data (4ep) Output:**
> ### Summary
Section 114 of the Bharatiya Nyaya Sanhita, 2023, defines 'Hurt' as causing bodily pain, disease, or infirmity to any person. It also includes a provision for 'Voluntarily causing grievous hurt,' which involves causing grievous hurt with the intention or knowledge of causing grievous hur

**Qwen3-VL-8B old data (2ep) Output:**
> ### Summary of Section 114 of the Bharatiya Nyaya Sanhita, 2023

Section 114 of the Bharatiya Nyaya Sanhita, 2023, deals with the concept of "voluntarily causing grievous hurt." This section is crucial in understanding the legal consequences of causing grievous hurt, which is a serious offense under

**Qwen3-VL-4B v2 (1ep, lr 1e-4, r32) Output:**
> ### Summary
Section 114 of the Bharatiya Nyaya Sanhita, 2023 deals with hurt. The provision, as set out in the evidence, is summarised below.

### Key Provisions
The text of the section reads as follows:
- Whoever causes bodily pain, disease or infirmity to any person is said to cause hurt.

### Not

**Qwen3-VL-4B v2 (1ep, lr 5e-5, r32) Output:**
> ### Summary
Section 114 of the Bharatiya Nyaya Sanhita, 2023 deals with hurt. The provision, as set out in the evidence, is summarised below.

### Key Provisions
The evidence provides the following:
- Whoever causes bodily pain, disease or infirmity to any person is said to cause hurt.

### Note on 

**Qwen3-VL-4B v2 (1ep, lr 1e-4, r64) Output:**
> ### Summary
Section 114 of the Bharatiya Nyaya Sanhita, 2023 deals with hurt. The provision, as set out in the evidence, is summarised below.

### Key Provisions
The evidence provides the following:
- Whoever causes bodily pain, disease or infirmity to any person is said to cause hurt.

### Note on 

**Qwen3-VL-8B v2 (1ep, lr 1e-4, r32) Output:**
> ### Summary
Section 114 of the Bharatiya Nyaya Sanhita, 2023 deals with hurt. The provision, as set out in the evidence, is summarised below.

### Key Provisions
The text of the section reads as follows:
- Whoever causes bodily pain, disease or infirmity to any person is said to cause hurt.

### Not

**Qwen3-VL-4B v2 (2ep, lr 1e-4, r32) Output:**
> ### Summary
Section 114 of the Bharatiya Nyaya Sanhita, 2023 deals with hurt. The evidence supplies the text of the section, reproduced below.

### Key Provisions
The text of the section reads as follows:
- Whoever causes bodily pain, disease or infirmity to any person is said to cause hurt.

### No

**Qwen3-VL-8B v2 (1ep, lr 2e-4, r32) Output:**
> ### Summary
Section 114 of the Bharatiya Nyaya Sanhita, 2023 deals with hurt. The provision, as set out in the evidence, is summarised below.

### Key Provisions
The text of the section reads as follows:
- Whoever causes bodily pain, disease or infirmity to any person is said to cause hurt.

### Not

**Qwen3-VL-8B v2 (2ep, lr 1e-4, r32) Output:**
> ### Summary
Section 114 of the Bharatiya Nyaya Sanhita, 2023 deals with hurt. The provision, as set out in the evidence, is summarised below.

### Key Provisions
The text of the section reads as follows:
- Whoever causes bodily pain, disease or infirmity to any person is said to cause hurt.

### Not

**Qwen3-VL-4B v2 (1ep, lr 2e-4, r32) Output:**
> ### Summary
Section 114 of the Bharatiya Nyaya Sanhita, 2023 deals with hurt. The provision, as set out in the evidence, is summarised below.

### Key Provisions
The evidence provides the following:
- Whoever causes bodily pain, disease or infirmity to any person is said to cause hurt.

### Note on 

---

### Test Sample 2:
**User Query:**
> Under what circumstance can a person accused of receiving stolen goods use their own statement of refusing to sell them below value as evidence?

**Gold Reference:**
> They may prove these statements because they are explanatory of conduct influenced by facts in issue, fitting the exception where an admission is relevant otherwise than as an admission. [Source: Section 19, BSA 2023]

**Qwen3-VL-4B (Base) Output:**
> A person accused of **receiving stolen goods** can **use their own statement of refusing to sell them below value** as **evidence in their defense**, but **only under specific legal circumstances** — typically, **if the statement is offered to show that they did not intend to profit from the goods o

**Qwen3-VL-8B (Base) Output:**
> Actually, **a person accused of receiving stolen goods cannot use their own statement of refusing to sell stolen goods “below value” as evidence** — **not because it’s inadmissible, but because it’s irrelevant and legally ineffective** in the context of the crime.

Here’s why:

### 1. **The Crime of

**Qwen3-VL-4B old data (1ep) Output:**
> ## Introduction
In the realm of legal proceedings, the admissibility of a person's own statement of refusing to sell stolen goods below value as evidence is a nuanced issue. This answer delves into the circumstances under which such a statement can be considered admissible, focusing on the legal pri

**Qwen3-VL-4B old data (2ep) Output:**
> ## Introduction
In the realm of legal proceedings, the admissibility of a person's statement of refusing to sell stolen goods below value as evidence is a nuanced issue that requires careful consideration. This answer delves into the circumstances under which such a statement can be used as evidence

**Qwen3-VL-4B old data (4ep) Output:**
> A person accused of receiving stolen goods can use their own statement of refusing to sell them below value as evidence if they are charged with receiving stolen property. This statement can be used to demonstrate that the accused was aware of the stolen nature of the goods and refused to sell them 

**Qwen3-VL-8B old data (2ep) Output:**
> ## Introduction
In the realm of criminal law, the prosecution of a person accused of receiving stolen goods often hinges on the evidence presented by the prosecution. One such piece of evidence that can be crucial is the accused's own statement of refusing to sell the goods below value. This stateme

**Qwen3-VL-4B v2 (1ep, lr 1e-4, r32) Output:**
> The statement can be used as evidence against them if the Court considers it relevant, but only if the Court is satisfied that the person had no reason to believe the goods were stolen. [Source: Section 157, BSA 2023]

**Qwen3-VL-4B v2 (1ep, lr 5e-5, r32) Output:**
> The statement can be used as evidence against them if the Court considers it relevant, and the Court may also consider the statement as a fact in issue. [Source: Section 160, BSA 2023]

**Qwen3-VL-4B v2 (1ep, lr 1e-4, r64) Output:**
> They can use it if the Court considers that the person is not likely to be able to produce the original receipt or the goods themselves. [Source: Section 117, BSA 2023]

**Qwen3-VL-8B v2 (1ep, lr 1e-4, r32) Output:**
> The statement can be used as evidence if the Court considers it relevant, but it cannot be used to prove that the accused knew the goods were stolen. [Source: Section 16, BSA 2023]

**Qwen3-VL-4B v2 (2ep, lr 1e-4, r32) Output:**
> The person can use their own statement as evidence only if the Court considers it relevant, which typically occurs when the prosecution fails to prove the accused actually received the goods. [Source: Section 23, BSA 2023]

**Qwen3-VL-8B v2 (1ep, lr 2e-4, r32) Output:**
> The statement can be used as evidence if the accused proves that the person who sold the goods to them knew or had reason to believe that the goods were stolen. [Source: Section 13, BSA 2023]

**Qwen3-VL-8B v2 (2ep, lr 1e-4, r32) Output:**
> The statement can be used as evidence only if the Court considers it to be a relevant fact, meaning it is legally admissible and pertinent to the case. [Source: Section 26, BSA 2023]

**Qwen3-VL-4B v2 (1ep, lr 2e-4, r32) Output:**
> The statement can be used as evidence if the Court considers it relevant, and the accused has not been convicted of the offence of receiving stolen property. [Source: Section 160, BSA 2023]

---

### Test Sample 3:
**User Query:**
> A major in the army disperses a dangerous mob without a Magistrate's order because communications are down. An hour later, the radio starts working and they contact the District Magistrate. What must the major do now?

**Gold Reference:**
> The section dictates that "if... it becomes practicable for him to communicate with an Executive Magistrate, he shall do so, and shall thenceforward obey the instructions of the Magistrate." [Source: Section 150, BNSS 2023]

**Qwen3-VL-4B (Base) Output:**
> The major must **report the action taken and seek formal approval or justification** — but crucially, **he must not act again without proper authority**.

Here’s the reasoning:

1. **Legal and Procedural Duty**: In most legal systems (especially in countries with a civil-military hierarchy like Indi

**Qwen3-VL-8B (Base) Output:**
> The major must **immediately report the action taken** to the District Magistrate and **request formal authorization or review** of the dispersal order, even though it was done without a magistrate’s order.

### Why?
Under most legal systems — including India’s (which the reference to “District Magi

**Qwen3-VL-4B old data (1ep) Output:**
> ## Introduction
In the context of military operations, the ability to communicate effectively is crucial for maintaining order and ensuring the safety of personnel. When a major in the army disperses a dangerous mob without a Magistrate's order due to communication breakdowns, it is essential to und

**Qwen3-VL-4B old data (2ep) Output:**
> ## Introduction
In the context of a military operation, the major's decision to disperse a dangerous mob without a Magistrate's order is a critical moment that requires careful consideration. The situation is further complicated by the fact that the radio has just started working, allowing the major

**Qwen3-VL-4B old data (4ep) Output:**
> ## Introduction
In the context of a military operation, the major's decision to disperse a dangerous mob without a Magistrate's order is a critical moment that requires careful consideration. The situation is further complicated by the fact that the radio has started working, allowing for communicat

**Qwen3-VL-8B old data (2ep) Output:**
> The major must immediately inform the District Magistrate about the situation, including the reason for the dispersal and the current status of the mob. This action is crucial to ensure that the Magistrate is aware of the situation and can take appropriate measures to maintain public safety. The maj

**Qwen3-VL-4B v2 (1ep, lr 1e-4, r32) Output:**
> Under sub-section (2), because the order was given without a Magistrate's order, "he shall forthwith report to the District Magistrate the fact that he has so done." [Source: Section 147, BNSS 2023]

**Qwen3-VL-4B v2 (1ep, lr 5e-5, r32) Output:**
> Under sub-section (2), because the order was not made "in accordance with the provisions of this section," the major "shall forthwith make a report to the District Magistrate of the reasons for the failure to obtain such order." [Source: Section 146, BNSS 2023]

**Qwen3-VL-4B v2 (1ep, lr 1e-4, r64) Output:**
> Under sub-section (2), because the dispersal was done without a Magistrate's order, the major "shall forthwith report to the District Magistrate the fact of such dispersal and the reasons for so doing." [Source: Section 149, BNSS 2023]

**Qwen3-VL-8B v2 (1ep, lr 1e-4, r32) Output:**
> Under sub-section (2), the major "shall forthwith report the fact to the District Magistrate and shall, if so required by the District Magistrate, produce the persons arrested before him." [Source: Section 149, BNSS 2023]

**Qwen3-VL-4B v2 (2ep, lr 1e-4, r32) Output:**
> Under sub-section (2), because the order was not made in the presence of a Magistrate, the major "shall forthwith communicate to the District Magistrate the substance of the order so made and the reasons for so making it." [Source: Section 149, BNSS 2023]

**Qwen3-VL-8B v2 (1ep, lr 2e-4, r32) Output:**
> Under sub-section (2), the major "shall forthwith report the fact to the District Magistrate and shall, if so required by the District Magistrate, produce the persons whom he has dispersed." [Source: Section 149, BNSS 2023]

**Qwen3-VL-8B v2 (2ep, lr 1e-4, r32) Output:**
> Under sub-section (2), the major "shall forthwith report the circumstances of the case to the District Magistrate, and shall, until the orders of the Magistrate are received, remain in the place in which he is, and hold the mob in check." [Source: Section 149, BNSS 2023]

**Qwen3-VL-4B v2 (1ep, lr 2e-4, r32) Output:**
> Under sub-section (2), because the order was not given by a Magistrate, the major "shall forthwith report to the District Magistrate the fact that he has taken such order." [Source: Section 148, BNSS 2023]

---

