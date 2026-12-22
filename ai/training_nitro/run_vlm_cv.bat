@echo off
rem Compares which part of the VLM to train (guide: VLM_ENCODER_EXPERIMENT.md).
rem Activate the Python environment first. Run it again to continue after a stop.
rem Usage: run_vlm_cv.bat           stage 1: A0 A1 A2 with 112 pixel frames
rem        run_vlm_cv.bat 128 A1    stage 2: one arm with 128 pixel frames
cd /d "%~dp0"
if not defined FW_WORK_DIR set "FW_WORK_DIR=D:\training_runs"
set PYTHONIOENCODING=utf-8
set "SIZE=%~1"
if "%SIZE%"=="" set "SIZE=112"
set "LIST=%~2 %~3 %~4 %~5"
if "%~2"=="" set "LIST=A0 A1 A2"
echo === Step 1: reference without a VLM ===
python vlm_cv.py --linear
if errorlevel 1 (echo FAILED at step 1 & pause & exit /b 1)
echo === Step 2: quick check of every arm ===
python vlm_cv.py --smoke --size %SIZE% --arms %LIST%
if errorlevel 1 (echo FAILED at step 2 & pause & exit /b 1)
echo === Step 3: training ===
python vlm_cv.py --size %SIZE% --arms %LIST%
if errorlevel 1 (echo STOPPED at step 3: run this file again with the same options to continue & pause & exit /b 1)
echo === Step 4: report ===
python vlm_cv.py --report
if errorlevel 1 (echo FAILED at step 4 & pause & exit /b 1)
echo DONE. Send back %FW_WORK_DIR%\vlm_cv\vlm_cv_results.zip
pause
