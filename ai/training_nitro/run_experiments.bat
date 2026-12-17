@echo off
rem Runs E0-E5 (variant D, seeds 42 43 44). About 3.5 hours on the Acer Nitro.
rem Runs are logged as RUN-008.0 (E0) to RUN-008.5 (E5).
rem Activate the Python environment first.
rem Usage: run_experiments.bat   (all)   or   run_experiments.bat E1 E2
cd /d "%~dp0"
if not defined FW_WORK_DIR set "FW_WORK_DIR=D:\training_runs"
set "LIST=%*"
if "%LIST%"=="" set "LIST=E0 E1 E2 E3 E4 E5"
echo === Step 1: quick check of every experiment (a few minutes) ===
for %%E in (%LIST%) do (
  python train_nitro.py --smoke --exp %%E
  if errorlevel 1 (echo CHECK FAILED at %%E & pause & exit /b 1)
)
echo === Step 2: training ===
for %%E in (%LIST%) do (
  python train_nitro.py --exp %%E --seeds 42 43 44 --dataset-id DS-004 --env-id ENV-04
  if errorlevel 1 (echo FAILED at %%E & pause & exit /b 1)
)
python compare_experiments.py
pause
