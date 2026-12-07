# Actual demo walkthrough

`docs/demo.gif` contains four screenshots captured by operating the public application at https://junghwan0516.github.io/joinscope/ on 2026-12-07.

1. The sample LEFT JOIN shows seven input orders, nine output rows and an amount of 1,300 (+30%).
2. Scrolling reveals customer C-01's two order rows and two customer rows.
3. Selecting INNER JOIN and clicking Inspect join shows eight output rows and 1,200 (+20%): duplication contributes 300 and an unmatched order excludes 100.
4. Selecting SQL to investigate shows the actual generated text-key query and multiplicity check.

The screens are actual application output, not an illustrated UI mockup. The GIF consists of four held frames rather than a continuous screen recording. A caption strip was added above each frame and all frames were resized equally to 1,100 pixels wide. Source CSV contents are fictional.

To assemble a replacement after capturing the same states as JPEG files:

```sh
python scripts/make_demo_gif.py /path/to/captured-frames
```

The assembler needs Pillow. Input filenames and hold durations are documented in that script. The static `docs/demo.svg` and `docs/demo.png` remain explicitly illustrated overviews, separate from this real-screen walkthrough.
