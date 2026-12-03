# 授業の課題・自主学習（Python）

講義の課題と自主学習で書いたプログラムです（Python・Jupyter Notebook）。
ライブラリの関数を使うだけでなく、手法の理論を理解したうえで実装することを目標に取り組みました。

## ファイル

| ファイル | 内容 | 主な使用ライブラリ |
| --- | --- | --- |
| `CV_p1_homography.ipynb` | **ホモグラフィー変換**：4 組の対応点からホモグラフィー行列を求め、逆変換とバイリニア補間で画像を射影変換します。画像の一部の正面化と、別の画像を四角形の領域にはめ込む合成を実装しました。 | NumPy、OpenCV、matplotlib（Google Colab） |
| `Classification.ipynb` | **クラス分類**：赤ワインの品質データ（1,599 件、11 個の測定値、品質 3〜8 の 6 クラス）を、最小二乗法による分類と確率的生成モデル（共通の共分散行列をもつ正規分布を仮定）で分類し、正解率と混同行列で比べました。 | NumPy、SciPy、pandas、matplotlib |
| `PCA_LDA.ipynb` | **PCA と LDA**：2 つの 2 次元正規分布から生成したデータに、ライブラリの関数を使わずに主成分分析（PCA）とフィッシャーの線形判別分析（LDA）を実装し、軸の角度ごとの評価値と比べて確かめました。 | NumPy、matplotlib |
| `Object_app_completed.py` | **画像認識アプリ**：Azure Computer Vision（Image Analysis 3.2）のクイックスタートのサンプルコードをもとに、画面（tkinter）で選んだ画像を API に送り、返ってきたタグと信頼度を表示するよう書き換えました。 | Azure Computer Vision SDK、tkinter |

## 注意

一部の Jupyter Notebook（.ipynb）は、GitHub 上でプレビューが正しく表示されないことがあります。
その場合はファイルをダウンロードし、Jupyter Notebook、JupyterLab、Visual Studio Code、または Google Colab で開いてください。
